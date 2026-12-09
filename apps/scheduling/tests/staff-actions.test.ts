import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '@/db/admin'
import { adminCapability } from '@/db/schema'
import type { AuthContext } from '@/auth/context'

// orch-review PR#41: staff-actions.ts (createStaffUser/setStaffRole/deactivateStaff/
// reactivateStaff/resetUserPassword/exportTeachers/exportAdmins) had ZERO tests before f47abec/
// 65bee02 wired the M3 'people'/'exports' admin_capability checkpoints in — so nobody had ever
// verified an admin actually gets rejected when the capability is missing, only that the Core
// functions (already covered by staff-admin.test.ts) behave correctly. This file pins the thin
// wrapper's own gate wiring: Core is mocked out, requireAdminCapability runs for REAL against a
// live Postgres (admin_capability has no FK to organization/user — see drizzle/0030 — so no
// org/member fixture is needed, just rows in that one table).

const { requireAuthContext } = vi.hoisted(() => ({ requireAuthContext: vi.fn() }))
vi.mock('@/auth/context', async (importActual) => ({
  ...(await importActual<typeof import('@/auth/context')>()),
  requireAuthContext,
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const core = vi.hoisted(() => ({
  createStaffUserCore: vi.fn(),
  setStaffRoleCore: vi.fn(),
  deactivateStaffCore: vi.fn(),
  reactivateStaffCore: vi.fn(),
}))
vi.mock('@/auth/staff', () => core)

const { resetUserPasswordCore } = vi.hoisted(() => ({ resetUserPasswordCore: vi.fn() }))
vi.mock('@/auth/password', () => ({ resetUserPasswordCore }))

const { listStaff } = vi.hoisted(() => ({ listStaff: vi.fn() }))
vi.mock('@/app/dashboard/users/data', () => ({ listStaff }))

import {
  createStaffUser,
  setStaffRole,
  deactivateStaff,
  reactivateStaff,
  resetUserPassword,
  exportTeachers,
} from '@/app/dashboard/users/staff-actions'

const org = 'org_staff_act'
const adminId = 'u_staff_act_admin'
const ownerId = 'u_staff_act_owner'
const adminCtx: AuthContext = {
  tenantId: org,
  userId: adminId,
  role: 'admin',
  isPlatformAdmin: false,
}
const ownerCtx: AuthContext = {
  tenantId: org,
  userId: ownerId,
  role: 'owner',
  isPlatformAdmin: false,
}

const grantCapability = (userId: string, capability: 'people' | 'exports') =>
  db.insert(adminCapability).values({
    id: `cap_sa_${userId}_${capability}`,
    tenantId: org,
    userId,
    capability,
  })

const cleanup = () => db.delete(adminCapability).where(eq(adminCapability.tenantId, org))

beforeEach(async () => {
  vi.clearAllMocks()
  await cleanup()
  requireAuthContext.mockResolvedValue(adminCtx)
  core.createStaffUserCore.mockResolvedValue({ userId: 'u_new' })
  core.setStaffRoleCore.mockResolvedValue(undefined)
  core.deactivateStaffCore.mockResolvedValue(undefined)
  core.reactivateStaffCore.mockResolvedValue(undefined)
  resetUserPasswordCore.mockResolvedValue(undefined)
  listStaff.mockResolvedValue([])
})
afterAll(cleanup)

describe('staff-actions — M3 people/exports capability gate', () => {
  it('createStaffUser：缺 people 能力的 admin 被拒，且从不触碰 Core', async () => {
    const res = await createStaffUser({
      name: 'T',
      email: 't@x.com',
      password: 'longenough123',
      role: 'teacher',
    })
    expect(res).toEqual({ ok: false, error: '无权新建该员工' })
    expect(core.createStaffUserCore).not.toHaveBeenCalled()
  })

  it('createStaffUser：授予 people 能力后放行', async () => {
    await grantCapability(adminId, 'people')
    const res = await createStaffUser({
      name: 'T',
      email: 't@x.com',
      password: 'longenough123',
      role: 'teacher',
    })
    expect(res).toEqual({ ok: true, userId: 'u_new' })
    expect(core.createStaffUserCore).toHaveBeenCalledTimes(1)
  })

  it('setStaffRole：缺 people 能力的 admin 被拒', async () => {
    const res = await setStaffRole('u_target', 'teacher')
    expect(res).toEqual({ ok: false, error: '无权修改角色' })
    expect(core.setStaffRoleCore).not.toHaveBeenCalled()
  })

  it('deactivateStaff：缺 people 能力的 admin 被拒', async () => {
    const res = await deactivateStaff('u_target')
    expect(res).toEqual({ ok: false, error: '无权停用该员工' })
    expect(core.deactivateStaffCore).not.toHaveBeenCalled()
  })

  it('reactivateStaff：缺 people 能力的 admin 被拒', async () => {
    const res = await reactivateStaff('u_target')
    expect(res).toEqual({ ok: false, error: '无权启用该员工' })
    expect(core.reactivateStaffCore).not.toHaveBeenCalled()
  })

  it('resetUserPassword：缺 people 能力的 admin 被拒，不消耗限流配额', async () => {
    const res = await resetUserPassword('u_target', 'brandNewPw123')
    expect(res).toEqual({ ok: false, error: '无权重置该账号密码' })
    expect(resetUserPasswordCore).not.toHaveBeenCalled()
  })

  it('exportTeachers：缺 exports 能力的 admin 被拒，返回具体文案而非笼统"导出失败"', async () => {
    const res = await exportTeachers()
    expect(res).toEqual({ ok: false, error: '无权导出' })
    expect(listStaff).not.toHaveBeenCalled()
  })

  it('exportTeachers：授予 exports 能力后放行', async () => {
    await grantCapability(adminId, 'exports')
    const res = await exportTeachers()
    expect(res.ok).toBe(true)
  })

  it('owner 不受 M3 能力体系约束 —— 未授予任何 admin_capability 也能新建员工', async () => {
    requireAuthContext.mockResolvedValue(ownerCtx)
    const res = await createStaffUser({
      name: 'T',
      email: 't@x.com',
      password: 'longenough123',
      role: 'teacher',
    })
    expect(res).toEqual({ ok: true, userId: 'u_new' })
  })
})
