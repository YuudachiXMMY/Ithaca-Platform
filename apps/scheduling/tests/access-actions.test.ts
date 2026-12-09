import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import { inArray } from 'drizzle-orm'
import { adminDb } from '@/db/admin'
import { organization, user, member, adminCapability, accessAuditLog } from '@/db/schema'
import type { AuthContext } from '@/auth/context'

// R3 review (orch-review PR#41)：updateAdminCapabilities(access-actions.ts)之前零测试覆盖。
// 这里只 mock 身份层(requireAuthContext/isSuperAdmin)和需要受控失败的审计写入
// (logAccessChange)，setAdminCapabilities/requireStaffTarget 都是真实实现、打真实的隔离测试
// 库——这样"事务失败时权限变更真的回滚"这条断言才是验证了真实行为，不是验证 mock 调用参数。

const { requireAuthContext } = vi.hoisted(() => ({ requireAuthContext: vi.fn() }))
vi.mock('@/auth/context', () => ({ requireAuthContext }))

const { isSuperAdmin } = vi.hoisted(() => ({ isSuperAdmin: vi.fn() }))
vi.mock('@/auth/staff-authz', () => ({ isSuperAdmin }))

const { logAccessChange } = vi.hoisted(() => ({ logAccessChange: vi.fn() }))
vi.mock('@/auth/access-audit', () => ({ logAccessChange }))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import { updateAdminCapabilities } from '@/app/dashboard/users/access-actions'
import { listAdminCapabilities } from '@/auth/admin-capabilities'

const orgA = 'org_access_act_a'
const orgB = 'org_access_act_b'
const superId = 'u_access_act_super'
const adminInOrgA = 'u_access_act_admin_a'
const adminInOrgB = 'u_access_act_admin_b' // 跨租户目标，用来验证 requireStaffTarget 拒绝

const superCtx: AuthContext = {
  tenantId: orgA,
  userId: superId,
  role: 'owner',
  isPlatformAdmin: true,
}

const cleanup = async () => {
  await adminDb
    .delete(adminCapability)
    .where(inArray(adminCapability.userId, [adminInOrgA, adminInOrgB]))
  await adminDb
    .delete(accessAuditLog)
    .where(inArray(accessAuditLog.targetUserId, [adminInOrgA, adminInOrgB]))
  await adminDb.delete(member).where(inArray(member.organizationId, [orgA, orgB]))
  await adminDb.delete(user).where(inArray(user.id, [superId, adminInOrgA, adminInOrgB]))
  await adminDb.delete(organization).where(inArray(organization.id, [orgA, orgB]))
}

describe('updateAdminCapabilities (DB integration)', () => {
  beforeAll(async () => {
    await cleanup()
    const now = new Date()
    await adminDb.insert(organization).values([
      { id: orgA, name: 'A', slug: 'access-act-a', createdAt: now },
      { id: orgB, name: 'B', slug: 'access-act-b', createdAt: now },
    ])
    await adminDb.insert(user).values([
      { id: superId, name: 'Super', email: 'super_access_act@x.com', emailVerified: true },
      { id: adminInOrgA, name: 'AdminA', email: 'admina_access_act@x.com', emailVerified: true },
      { id: adminInOrgB, name: 'AdminB', email: 'adminb_access_act@x.com', emailVerified: true },
    ])
    await adminDb.insert(member).values([
      {
        id: 'm_access_act_super',
        organizationId: orgA,
        userId: superId,
        role: 'owner',
        createdAt: now,
      },
      {
        id: 'm_access_act_admin_a',
        organizationId: orgA,
        userId: adminInOrgA,
        role: 'admin',
        createdAt: now,
      },
      {
        id: 'm_access_act_admin_b',
        organizationId: orgB,
        userId: adminInOrgB,
        role: 'admin',
        createdAt: now,
      },
    ])
  })
  afterAll(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    requireAuthContext.mockResolvedValue(superCtx)
    isSuperAdmin.mockReturnValue(true)
    logAccessChange.mockResolvedValue(undefined)
  })

  it('非超管直接拒绝', async () => {
    isSuperAdmin.mockReturnValue(false)
    const res = await updateAdminCapabilities(adminInOrgA, ['courses'])
    expect(res).toEqual({ ok: false, error: '无权管理管理员权限' })
  })

  it('R3 核心回归：跨租户 targetUserId 被 requireStaffTarget 拒绝，不写入任何权限行', async () => {
    const res = await updateAdminCapabilities(adminInOrgB, ['courses'])
    expect(res.ok).toBe(false)
    expect(logAccessChange).not.toHaveBeenCalled()
    // superCtx 的 tenantId 是 orgA，adminInOrgB 属于 orgB——用 orgA 的 ctx 去查，RLS 下只能看到
    // orgA 范围内的行，验证没有写入任何这个 targetUserId 的脏数据。
    const rows = await listAdminCapabilities(superCtx, adminInOrgB)
    expect(rows).toEqual([])
  })

  it('正常路径：权限变更 + 审计记录一起落库', async () => {
    const res = await updateAdminCapabilities(adminInOrgA, ['courses', 'exports'])
    expect(res).toEqual({ ok: true })
    const rows = await listAdminCapabilities(superCtx, adminInOrgA)
    expect(new Set(rows)).toEqual(new Set(['courses', 'exports']))
    expect(logAccessChange).toHaveBeenCalledWith(
      superCtx,
      expect.objectContaining({ targetUserId: adminInOrgA, action: 'update_capabilities' }),
      expect.anything(),
    )
  })

  it('R3 核心回归：审计写入失败时，权限变更随事务一起回滚（不会半生效）', async () => {
    // 先确认起点
    const before = await listAdminCapabilities(superCtx, adminInOrgA)
    logAccessChange.mockRejectedValue(new Error('ECONNREFUSED'))
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const res = await updateAdminCapabilities(adminInOrgA, ['website']) // 试图改成一个全新的集合
    expect(res).toEqual({ ok: false, error: '保存权限失败' })

    const after = await listAdminCapabilities(superCtx, adminInOrgA)
    expect(new Set(after)).toEqual(new Set(before)) // 没有变化——事务整体回滚
    errSpy.mockRestore()
  })
})
