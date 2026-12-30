'use server'

import * as Sentry from '@sentry/nextjs'
import { revalidatePath } from 'next/cache'
import { AuthError, requireAuthContext } from '@/auth/context'
import { requirePermission } from '@/auth/authorize'
import { requireAdminCapability } from '@/auth/admin-capability-gate'
import {
  createPortalUserCore,
  linkPortalUserCore,
  unlinkPortalUserCore,
  type CreatePortalUserInput,
  type LinkPortalUserInput,
} from '@/auth/provision'
import {
  updateUserInfoCore,
  setUserNoteCore,
  deactivateStaffCore,
  reactivateStaffCore,
  type UpdateUserInfoInput,
} from '@/auth/staff'
import { BusinessError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format-datetime'
import type { ExportResult } from '@/components/ui/export-button'
import { listPortalUsers } from './data'

// Business errors are returned as DATA (not thrown) so Chinese messages ("该邮箱已被其他账号占用", …)
// survive Next.js's production redaction of thrown Server-Action messages (React #441) — mirrors
// students/portal-actions.ts.
export type CreateUserResult =
  { ok: true; userId: string; email: string; created: boolean } | { ok: false; error: string }
export type MutResult = { ok: true } | { ok: false; error: string }

// Create a parent/student login (no student link yet). Only org managers may mint logins.
export async function createPortalUser(input: CreatePortalUserInput): Promise<CreateUserResult> {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { member: ['create'] })
  await requireAdminCapability(ctx, 'people')
  try {
    const res = await createPortalUserCore(ctx, input)
    revalidatePath('/dashboard/users')
    return { ok: true, ...res }
  } catch (e) {
    Sentry.captureException(e)
    console.error('createPortalUser failed', e)
    return { ok: false, error: e instanceof Error ? e.message : '新建用户失败' }
  }
}

// Assign an existing portal user to a student (idempotent). Both "parent → student" and
// "student → parent" UI directions call this.
export async function linkPortalUser(input: LinkPortalUserInput): Promise<MutResult> {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { member: ['create'] })
  await requireAdminCapability(ctx, 'people')
  try {
    await linkPortalUserCore(ctx, input)
    revalidatePath('/dashboard/users')
    return { ok: true }
  } catch (e) {
    Sentry.captureException(e)
    console.error('linkPortalUser failed', e)
    return { ok: false, error: e instanceof Error ? e.message : '关联失败' }
  }
}

export async function unlinkPortalUser(userId: string, studentId: string): Promise<MutResult> {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { member: ['delete'] })
  await requireAdminCapability(ctx, 'people')
  try {
    await unlinkPortalUserCore(ctx, userId, studentId)
    revalidatePath('/dashboard/users')
    return { ok: true }
  } catch (e) {
    Sentry.captureException(e)
    console.error('unlinkPortalUser failed', e)
    return { ok: false, error: e instanceof Error ? e.message : '解绑失败' }
  }
}

// Edit an account's display name + login email (家长/教师/管理员 「编辑」). Five-step boundary mirroring
// staff-actions.ts: coarse member:create gate INSIDE the try, then the fine tiered gate lives in the core
// (assertCanManageRole). AuthError('FORBIDDEN') is translated to a Chinese message so the raw code never
// leaks; the core's own '该邮箱已被占用' / '不能在此编辑自己的信息' surface as data (React #441-safe).
export async function updateUserInfo(
  targetUserId: string,
  input: UpdateUserInfoInput,
): Promise<MutResult> {
  const ctx = await requireAuthContext()
  try {
    requirePermission(ctx, { member: ['create'] })
    await requireAdminCapability(ctx, 'people')
    await updateUserInfoCore(ctx, targetUserId, input)
    revalidatePath('/dashboard/users')
    return { ok: true }
  } catch (e) {
    console.error('updateUserInfo failed', e)
    if (e instanceof AuthError) return { ok: false, error: '无权编辑该账号信息' }
    // CWE-209: forward ONLY a BusinessError's message (safe by construction). A raw ZodError / DB fault must
    // never reach the client verbatim — collapse it to a generic fallback.
    if (e instanceof BusinessError) return { ok: false, error: e.message }
    Sentry.captureException(e)
    return { ok: false, error: '保存失败' }
  }
}

// Set/clear the admin-internal note on a parent/teacher/admin account. Same tiered gate (annotating an
// admin/owner account is super-admin-only, enforced in the core).
export async function setUserNote(targetUserId: string, note: string): Promise<MutResult> {
  const ctx = await requireAuthContext()
  try {
    requirePermission(ctx, { member: ['create'] })
    await requireAdminCapability(ctx, 'people')
    await setUserNoteCore(ctx, targetUserId, note)
    revalidatePath('/dashboard/users')
    return { ok: true }
  } catch (e) {
    console.error('setUserNote failed', e)
    if (e instanceof AuthError) return { ok: false, error: '无权编辑该账号备注' }
    if (e instanceof BusinessError) return { ok: false, error: e.message }
    Sentry.captureException(e)
    return { ok: false, error: '保存备注失败' }
  }
}

// M0.3: 家长(门户)账号的启用/停用。复用 deactivateStaffCore/reactivateStaffCore —— 它们对
// 非管理员角色本来就只走 assertCanManageRole 的 member:create 分支(parent/student 不是
// isAdminRole),不存在"借道管理员专属权限"的问题,见 tests/staff-admin.test.ts 的跨角色复用测试。
export async function deactivatePortalUser(targetUserId: string): Promise<MutResult> {
  const ctx = await requireAuthContext()
  try {
    requirePermission(ctx, { member: ['create'] })
    await requireAdminCapability(ctx, 'people')
    await deactivateStaffCore(ctx, targetUserId)
    revalidatePath('/dashboard/users')
    return { ok: true }
  } catch (e) {
    console.error('deactivatePortalUser failed', e)
    if (e instanceof AuthError) return { ok: false, error: '无权停用该账号' }
    Sentry.captureException(e)
    return { ok: false, error: e instanceof Error ? e.message : '停用失败' }
  }
}

export async function reactivatePortalUser(targetUserId: string): Promise<MutResult> {
  const ctx = await requireAuthContext()
  try {
    requirePermission(ctx, { member: ['create'] })
    await requireAdminCapability(ctx, 'people')
    await reactivateStaffCore(ctx, targetUserId)
    revalidatePath('/dashboard/users')
    return { ok: true }
  } catch (e) {
    console.error('reactivatePortalUser failed', e)
    if (e instanceof AuthError) return { ok: false, error: '无权启用该账号' }
    Sentry.captureException(e)
    return { ok: false, error: e instanceof Error ? e.message : '启用失败' }
  }
}

// M0.4: 家长 tab 的 CSV 导出 —— 导出全量(不受当前分页影响,只受 kind:'parent' 过滤),
// 镜像站点控制台 exportContacts/exportSubscribers 的"导出全表,不是只导出当前页"取舍。
export async function exportParents(): Promise<ExportResult> {
  try {
    const ctx = await requireAuthContext()
    requirePermission(ctx, { member: ['create'] })
    await requireAdminCapability(ctx, 'exports')
    const rows = await listPortalUsers(ctx, { kind: 'parent' })
    return {
      ok: true,
      filename: 'parents',
      headers: ['姓名', '邮箱', '角色', '关联学生', '状态', '创建时间'],
      rows: rows.map((u) => [
        u.name,
        u.email,
        u.role,
        u.students.map((s) => s.name).join(' / '),
        u.banned ? '已停用' : '在用',
        formatDateTime(u.createdAt),
      ]),
    }
  } catch (e) {
    console.error('exportParents failed', e)
    // R3 review：与 exportStudents/exportStaffRows 同一个漏洞，顺手一起修——无权限时应返回
    // "无权导出"，不是笼统的"导出失败"。
    if (e instanceof AuthError) return { ok: false, error: '无权导出' }
    Sentry.captureException(e)
    return { ok: false, error: '导出失败' }
  }
}
