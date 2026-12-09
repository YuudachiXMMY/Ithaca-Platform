import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '@/db/admin'
import { adminCapability } from '@/db/schema'
import type { AuthContext } from '@/auth/context'

// user-actions.ts (createPortalUser/linkPortalUser/unlinkPortalUser/updateUserInfo/setUserNote/
// deactivatePortalUser/reactivatePortalUser/exportParents) wires the M3 'people'/'exports'
// admin_capability checkpoints. Mirrors tests/staff-actions.test.ts: Core is mocked,
// requireAdminCapability runs for real against a live Postgres (admin_capability has no FK, so
// no org/member fixture needed). Each denial case is paired with a grant case for the SAME
// function — a copy-pasted checkpoint with the wrong capability string would still pass the
// denial test, so only the matching grant test can catch it.
//
// Note on throw-vs-return: createPortalUser/linkPortalUser/unlinkPortalUser place
// requireAdminCapability OUTSIDE their try block (pre-existing in this file, same placement as
// their requirePermission check right above it) — a denial REJECTS the promise. updateUserInfo/
// setUserNote/deactivatePortalUser/reactivatePortalUser/exportParents place it INSIDE their try —
// a denial resolves {ok:false}. Each test below matches its function's actual (pre-existing)
// contract rather than imposing a new one.

const { requireAuthContext } = vi.hoisted(() => ({ requireAuthContext: vi.fn() }))
vi.mock('@/auth/context', async (importActual) => ({
  ...(await importActual<typeof import('@/auth/context')>()),
  requireAuthContext,
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const provisionCore = vi.hoisted(() => ({
  createPortalUserCore: vi.fn(),
  linkPortalUserCore: vi.fn(),
  unlinkPortalUserCore: vi.fn(),
}))
vi.mock('@/auth/provision', () => provisionCore)

const staffCore = vi.hoisted(() => ({
  updateUserInfoCore: vi.fn(),
  setUserNoteCore: vi.fn(),
  deactivateStaffCore: vi.fn(),
  reactivateStaffCore: vi.fn(),
}))
vi.mock('@/auth/staff', () => staffCore)

const { listPortalUsers } = vi.hoisted(() => ({ listPortalUsers: vi.fn() }))
vi.mock('@/app/dashboard/users/data', () => ({ listPortalUsers }))

import {
  createPortalUser,
  linkPortalUser,
  unlinkPortalUser,
  updateUserInfo,
  setUserNote,
  deactivatePortalUser,
  reactivatePortalUser,
  exportParents,
} from '@/app/dashboard/users/user-actions'

const org = 'org_user_act'
const adminId = 'u_user_act_admin'
const ownerId = 'u_user_act_owner'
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

const grantCapability = (capability: 'people' | 'exports') =>
  db
    .insert(adminCapability)
    .values({ id: `cap_ua_${adminId}_${capability}`, tenantId: org, userId: adminId, capability })

const cleanup = () => db.delete(adminCapability).where(eq(adminCapability.tenantId, org))

beforeEach(async () => {
  vi.clearAllMocks()
  await cleanup()
  requireAuthContext.mockResolvedValue(adminCtx)
  provisionCore.createPortalUserCore.mockResolvedValue({
    userId: 'u_new',
    email: 'new@x.com',
    created: true,
  })
  provisionCore.linkPortalUserCore.mockResolvedValue(undefined)
  provisionCore.unlinkPortalUserCore.mockResolvedValue(undefined)
  staffCore.updateUserInfoCore.mockResolvedValue(undefined)
  staffCore.setUserNoteCore.mockResolvedValue(undefined)
  staffCore.deactivateStaffCore.mockResolvedValue(undefined)
  staffCore.reactivateStaffCore.mockResolvedValue(undefined)
  listPortalUsers.mockResolvedValue([])
})
afterAll(cleanup)

describe('user-actions — M3 people/exports capability gate', () => {
  it('createPortalUser：缺 people 能力的 admin 被拒绝（throws，不是 resolve {ok:false}）——与紧邻的 requirePermission 同样放在 try 之外', async () => {
    await expect(
      createPortalUser({ name: 'P', kind: 'parent', password: 'longenough123' }),
    ).rejects.toThrow('FORBIDDEN')
    expect(provisionCore.createPortalUserCore).not.toHaveBeenCalled()
  })

  it('createPortalUser：授予 people 能力后放行', async () => {
    await grantCapability('people')
    const res = await createPortalUser({ name: 'P', kind: 'parent', password: 'longenough123' })
    expect(res).toEqual({ ok: true, userId: 'u_new', email: 'new@x.com', created: true })
  })

  it('linkPortalUser：缺 people 能力的 admin 被拒绝（throws）', async () => {
    await expect(linkPortalUser({ userId: 'u1', studentId: 's1' })).rejects.toThrow('FORBIDDEN')
    expect(provisionCore.linkPortalUserCore).not.toHaveBeenCalled()
  })

  it('linkPortalUser：授予 people 能力后放行', async () => {
    await grantCapability('people')
    const res = await linkPortalUser({ userId: 'u1', studentId: 's1' })
    expect(res).toEqual({ ok: true })
    expect(provisionCore.linkPortalUserCore).toHaveBeenCalledTimes(1)
  })

  it('unlinkPortalUser：缺 people 能力的 admin 被拒绝（throws）', async () => {
    await expect(unlinkPortalUser('u1', 's1')).rejects.toThrow('FORBIDDEN')
    expect(provisionCore.unlinkPortalUserCore).not.toHaveBeenCalled()
  })

  it('unlinkPortalUser：授予 people 能力后放行', async () => {
    await grantCapability('people')
    const res = await unlinkPortalUser('u1', 's1')
    expect(res).toEqual({ ok: true })
    expect(provisionCore.unlinkPortalUserCore).toHaveBeenCalledTimes(1)
  })

  it('updateUserInfo：缺 people 能力的 admin 被拒绝（resolve {ok:false}）', async () => {
    const res = await updateUserInfo('u1', { name: 'X', email: 'x@x.com' })
    expect(res).toEqual({ ok: false, error: '无权编辑该账号信息' })
    expect(staffCore.updateUserInfoCore).not.toHaveBeenCalled()
  })

  it('updateUserInfo：授予 people 能力后放行', async () => {
    await grantCapability('people')
    const res = await updateUserInfo('u1', { name: 'X', email: 'x@x.com' })
    expect(res).toEqual({ ok: true })
    expect(staffCore.updateUserInfoCore).toHaveBeenCalledTimes(1)
  })

  it('setUserNote：缺 people 能力的 admin 被拒绝', async () => {
    const res = await setUserNote('u1', '备注')
    expect(res).toEqual({ ok: false, error: '无权编辑该账号备注' })
    expect(staffCore.setUserNoteCore).not.toHaveBeenCalled()
  })

  it('setUserNote：授予 people 能力后放行', async () => {
    await grantCapability('people')
    const res = await setUserNote('u1', '备注')
    expect(res).toEqual({ ok: true })
    expect(staffCore.setUserNoteCore).toHaveBeenCalledTimes(1)
  })

  it('deactivatePortalUser：缺 people 能力的 admin 被拒绝', async () => {
    const res = await deactivatePortalUser('u1')
    expect(res).toEqual({ ok: false, error: '无权停用该账号' })
    expect(staffCore.deactivateStaffCore).not.toHaveBeenCalled()
  })

  it('deactivatePortalUser：授予 people 能力后放行', async () => {
    await grantCapability('people')
    const res = await deactivatePortalUser('u1')
    expect(res).toEqual({ ok: true })
    expect(staffCore.deactivateStaffCore).toHaveBeenCalledTimes(1)
  })

  it('reactivatePortalUser：缺 people 能力的 admin 被拒绝', async () => {
    const res = await reactivatePortalUser('u1')
    expect(res).toEqual({ ok: false, error: '无权启用该账号' })
    expect(staffCore.reactivateStaffCore).not.toHaveBeenCalled()
  })

  it('reactivatePortalUser：授予 people 能力后放行', async () => {
    await grantCapability('people')
    const res = await reactivatePortalUser('u1')
    expect(res).toEqual({ ok: true })
    expect(staffCore.reactivateStaffCore).toHaveBeenCalledTimes(1)
  })

  it('exportParents：缺 exports 能力的 admin 被拒绝，返回具体文案', async () => {
    const res = await exportParents()
    expect(res).toEqual({ ok: false, error: '无权导出' })
    expect(listPortalUsers).not.toHaveBeenCalled()
  })

  it('exportParents：授予 exports 能力后放行', async () => {
    await grantCapability('exports')
    const res = await exportParents()
    expect(res.ok).toBe(true)
  })

  it('owner 不受 M3 能力体系约束', async () => {
    requireAuthContext.mockResolvedValue(ownerCtx)
    const res = await updateUserInfo('u1', { name: 'X', email: 'x@x.com' })
    expect(res).toEqual({ ok: true })
  })

  it('owner 不受 M3 能力体系约束 —— throw 风格的 linkPortalUser 同样不受影响', async () => {
    requireAuthContext.mockResolvedValue(ownerCtx)
    const res = await linkPortalUser({ userId: 'u1', studentId: 's1' })
    expect(res).toEqual({ ok: true })
    expect(provisionCore.linkPortalUserCore).toHaveBeenCalledTimes(1)
  })
})
