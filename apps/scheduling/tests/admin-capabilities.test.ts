import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { inArray } from 'drizzle-orm'
import { db } from '@/db'
import { adminDb } from '@/db/admin'
import { organization, user, member, adminCapability } from '@/db/schema'
import type { AuthContext } from '@/auth/context'
import {
  listAdminCapabilities,
  setAdminCapabilities,
  seedDefaultAdminCapabilities,
  clearAdminCapabilities,
  hasAdminCapability,
  DEFAULT_ADMIN_CAPABILITIES,
} from '@/auth/admin-capabilities'

// M3: 管理员细颗粒权限表(admin_capability)的 CRUD，DB 集成测试（镜像 staff-admin.test.ts 的风格）。
const orgA = 'org_admincap_a'
const orgB = 'org_admincap_b'
const adminA = 'u_admincap_admin_a'
const adminB = 'u_admincap_admin_b'

const ctxFor = (tenantId: string, userId: string): AuthContext => ({
  tenantId,
  userId,
  role: 'admin',
  isPlatformAdmin: false,
})

const cleanup = async () => {
  // admin_capability 受 RLS 约束，裸 db(app_rt)没设 GUC 删不掉，走 adminDb(tests/ 的合法用法)。
  await adminDb.delete(adminCapability).where(inArray(adminCapability.userId, [adminA, adminB]))
  await db.delete(member).where(inArray(member.organizationId, [orgA, orgB]))
  await db.delete(user).where(inArray(user.id, [adminA, adminB]))
  await db.delete(organization).where(inArray(organization.id, [orgA, orgB]))
}

describe('admin-capabilities (DB integration)', () => {
  beforeAll(async () => {
    await cleanup()
    const now = new Date()
    await db.insert(organization).values([
      { id: orgA, name: 'Admin Cap A', slug: orgA, createdAt: now },
      { id: orgB, name: 'Admin Cap B', slug: orgB, createdAt: now },
    ])
    await db.insert(user).values([
      { id: adminA, name: 'Admin A', email: 'admincap_a@x.com', emailVerified: true },
      { id: adminB, name: 'Admin B', email: 'admincap_b@x.com', emailVerified: true },
    ])
    await db.insert(member).values([
      { id: 'm_admincap_a', organizationId: orgA, userId: adminA, role: 'admin', createdAt: now },
      { id: 'm_admincap_b', organizationId: orgB, userId: adminB, role: 'admin', createdAt: now },
    ])
  })
  afterAll(cleanup)

  it('新账号没有任何权限', async () => {
    expect(await listAdminCapabilities(ctxFor(orgA, adminA), adminA)).toEqual([])
    expect(await hasAdminCapability(ctxFor(orgA, adminA), adminA, 'people')).toBe(false)
  })

  it('seedDefaultAdminCapabilities 落地 Figma 的默认值集合', async () => {
    await seedDefaultAdminCapabilities(ctxFor(orgA, adminA), adminA)
    const caps = await listAdminCapabilities(ctxFor(orgA, adminA), adminA)
    expect(new Set(caps)).toEqual(new Set(DEFAULT_ADMIN_CAPABILITIES))
  })

  it('setAdminCapabilities 是整体替换：加一项、减一项同时生效', async () => {
    await setAdminCapabilities(ctxFor(orgA, adminA), adminA, ['people', 'exports'])
    const caps = await listAdminCapabilities(ctxFor(orgA, adminA), adminA)
    expect(new Set(caps)).toEqual(new Set(['people', 'exports']))
    expect(await hasAdminCapability(ctxFor(orgA, adminA), adminA, 'schedule')).toBe(false)
    expect(await hasAdminCapability(ctxFor(orgA, adminA), adminA, 'exports')).toBe(true)
  })

  it('setAdminCapabilities([]) 等价于清空，且与 clearAdminCapabilities 行为一致', async () => {
    await setAdminCapabilities(ctxFor(orgA, adminA), adminA, [])
    expect(await listAdminCapabilities(ctxFor(orgA, adminA), adminA)).toEqual([])

    await seedDefaultAdminCapabilities(ctxFor(orgA, adminA), adminA)
    await clearAdminCapabilities(ctxFor(orgA, adminA), adminA)
    expect(await listAdminCapabilities(ctxFor(orgA, adminA), adminA)).toEqual([])
  })

  it('跨租户隔离：A 租户的授权对同 userId 在 B 租户不可见（forTenant 作用域）', async () => {
    await setAdminCapabilities(ctxFor(orgA, adminA), adminA, ['people'])
    // 同一个 userId 常量在另一个租户下查，forTenant 的 tenantId 作用域应该读到空。
    expect(await listAdminCapabilities(ctxFor(orgB, adminA), adminA)).toEqual([])
  })

  it('两个管理员的权限互不影响', async () => {
    await setAdminCapabilities(ctxFor(orgA, adminA), adminA, ['people'])
    await setAdminCapabilities(ctxFor(orgB, adminB), adminB, ['courses', 'website'])
    expect(await listAdminCapabilities(ctxFor(orgA, adminA), adminA)).toEqual(['people'])
    expect(new Set(await listAdminCapabilities(ctxFor(orgB, adminB), adminB))).toEqual(
      new Set(['courses', 'website']),
    )
  })
})
