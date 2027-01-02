'use server'

import * as Sentry from '@sentry/nextjs'
import { revalidatePath } from 'next/cache'
import { db } from '@/db'
import { requireAuthContext } from '@/auth/context'
import { isSuperAdmin } from '@/auth/staff-authz'
import { requireStaffTarget } from '@/auth/staff'
import {
  setAdminCapabilities,
  listAdminCapabilities,
  ADMIN_CAPABILITIES,
  type AdminCapability,
} from '@/auth/admin-capabilities'
import { logAccessChange } from '@/auth/access-audit'

export type MutResult = { ok: true } | { ok: false; error: string }

// Access 页(/dashboard/users/access)的唯一 Server Action。只有超管(ctx.isPlatformAdmin，见
// src/auth/staff-authz.ts 的 isSuperAdmin)可写——跟 /dashboard/site 的 requireSiteAdmin 同一个
// 判断依据，这里不复用那个助手是因为它的错误语义是"官网控制台"专用文案，直接内联判断更清楚。
export async function updateAdminCapabilities(
  targetUserId: string,
  capabilities: AdminCapability[],
): Promise<MutResult> {
  const ctx = await requireAuthContext()
  if (!isSuperAdmin(ctx)) return { ok: false, error: '无权管理管理员权限' }
  // R3 review：和 impersonate-actions.ts 的 impersonateAdmin 对称——补上"目标必须属于本机构"
  // 这条校验。之前缺这一步时，超管对跨租户 targetUserId 调用会静默写入一条 tenant_id/userId
  // 错配的 admin_capability 孤儿行，不构成提权，但是真实的数据完整性缺口。
  try {
    await requireStaffTarget(ctx, targetUserId)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '该用户不属于本机构' }
  }
  const valid = capabilities.filter((c) => (ADMIN_CAPABILITIES as readonly string[]).includes(c))
  try {
    // R3 review：权限变更和审计记录包进同一个事务——两者要么一起成功要么一起回滚。之前审计
    // 写入失败时，权限变更已经落库但函数整体返回 {ok:false}，调用方重试会把 before 算成已经
    // 变更后的新状态，diff 出"无变化"，真正发生的那次授予/收回从此在审计里永久消失。
    await db.transaction(async (tx) => {
      const before = await listAdminCapabilities(ctx, targetUserId, tx)
      await setAdminCapabilities(ctx, targetUserId, valid, tx)
      const added = valid.filter((c) => !before.includes(c))
      const removed = before.filter((c) => !valid.includes(c))
      const detail =
        [
          added.length && `授予: ${added.join('、')}`,
          removed.length && `收回: ${removed.join('、')}`,
        ]
          .filter(Boolean)
          .join('；') || '无变化'
      await logAccessChange(ctx, { targetUserId, action: 'update_capabilities', detail }, tx)
    })
    revalidatePath('/dashboard/users/access')
    return { ok: true }
  } catch (e) {
    Sentry.captureException(e)
    console.error('updateAdminCapabilities failed', {
      targetUserId,
      actorUserId: ctx.userId,
      error: e,
    })
    return { ok: false, error: '保存权限失败' }
  }
}
