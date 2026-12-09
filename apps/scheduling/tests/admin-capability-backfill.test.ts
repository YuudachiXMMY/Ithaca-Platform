import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { inArray, sql } from 'drizzle-orm'
import { adminDb } from '@/db/admin'
import { organization, user, member, adminCapability } from '@/db/schema'
import { DEFAULT_ADMIN_CAPABILITIES } from '@/auth/admin-capabilities'

// R3 review (orch-review PR#41)：drizzle/0030_admin_capability.sql 里的"flag day"回填 SQL
// （给迁移上线前就已经是 admin 的账号自动授予默认权限）之前没有任何自动化测试真的跑过这段 SQL——
// admin-capabilities.test.ts/staff-admin.test.ts 测的都是应用层的 seedDefaultAdminCapabilities，
// 走的是 TS 代码路径，从不触发这段只在 db:migrate 时跑一次的迁移 SQL。这里直接把那段 INSERT
// 原文复制过来对一个全新的合成租户执行（跟生产迁移跑的是同一段逻辑），验证角色匹配条件：
// 命中 'admin'（包括 "admin,teacher" 这种多角色字符串）、排除 'owner'（包括 "owner,admin"
// 这种同时持有两个角色的边界情况）、owner/teacher 不受影响。
//
// 两处偏离：(1) WHERE 子句额外 AND 上 m.organization_id = 本测试的合成租户 id，把回填范围锁定在
// 的合成租户内——生产迁移在真实的"只跑一次"场景下处理全表是安全的，但在共享的测试库里裸跑同一句
// 不加租户限制的 UPDATE 类语句，会把其它测试文件残留的 fixture 数据也捎带处理，属于测试隔离问题
// 而不是这段 SQL 本身的逻辑问题。(2) cap.capability 显式 cast 成 admin_capability_kind——0030 原文
// 当时 capability 列还是裸 text，不需要 cast；0032 把列类型改成了 pgEnum。历史迁移按顺序重放时
// (0030 先跑、列还是 text，0032 后跑才转型) 不受影响，但这个测试是直接对**当前已跑完 0032 的
// schema**重放 0030 的回填逻辑，所以要显式 cast 来匹配现在的列类型——这正是以后任何新装的实例会
// 遇到的真实状态(0030+0032 都已经跑过)。两处偏离都不影响被测的角色匹配逻辑本身。
const BACKFILL_SQL_FOR_ORG = (orgId: string) => sql`
  INSERT INTO "admin_capability" ("id", "tenant_id", "user_id", "capability", "created_at")
  SELECT gen_random_uuid()::text, m.organization_id, m.user_id, cap.capability::"admin_capability_kind", now()
  FROM "member" m
  CROSS JOIN (VALUES ('people'), ('schedule'), ('reports')) AS cap(capability)
  WHERE m.organization_id = ${orgId}
  AND 'admin' = ANY(
    SELECT trim(part) FROM unnest(string_to_array(m.role, ',')) AS part
  )
  AND NOT ('owner' = ANY(
    SELECT trim(part) FROM unnest(string_to_array(m.role, ',')) AS part
  ))
  ON CONFLICT ("tenant_id", "user_id", "capability") DO NOTHING
`

const org = 'org_cap_backfill'
const ownerId = 'u_cap_backfill_owner'
const adminId = 'u_cap_backfill_admin'
const hybridAdminTeacherId = 'u_cap_backfill_hybrid_at' // "admin,teacher"
const hybridOwnerAdminId = 'u_cap_backfill_hybrid_oa' // "owner,admin" —— 必须被排除
const teacherId = 'u_cap_backfill_teacher'
const allIds = [ownerId, adminId, hybridAdminTeacherId, hybridOwnerAdminId, teacherId]

const cleanup = async () => {
  await adminDb.delete(adminCapability).where(inArray(adminCapability.userId, allIds))
  await adminDb.delete(member).where(inArray(member.organizationId, [org]))
  await adminDb.delete(user).where(inArray(user.id, allIds))
  await adminDb.delete(organization).where(inArray(organization.id, [org]))
}

describe('0030_admin_capability.sql backfill (DB integration)', () => {
  beforeAll(async () => {
    await cleanup()
    const now = new Date()
    await adminDb
      .insert(organization)
      .values({ id: org, name: 'Backfill', slug: org, createdAt: now })
    await adminDb
      .insert(user)
      .values(allIds.map((id) => ({ id, name: id, email: `${id}@x.com`, emailVerified: true })))
    await adminDb.insert(member).values([
      { id: 'm_cb_owner', organizationId: org, userId: ownerId, role: 'owner', createdAt: now },
      { id: 'm_cb_admin', organizationId: org, userId: adminId, role: 'admin', createdAt: now },
      {
        id: 'm_cb_hybrid_at',
        organizationId: org,
        userId: hybridAdminTeacherId,
        role: 'admin,teacher',
        createdAt: now,
      },
      {
        id: 'm_cb_hybrid_oa',
        organizationId: org,
        userId: hybridOwnerAdminId,
        role: 'owner,admin',
        createdAt: now,
      },
      {
        id: 'm_cb_teacher',
        organizationId: org,
        userId: teacherId,
        role: 'teacher',
        createdAt: now,
      },
    ])
    // 模拟"迁移前就存在"的成员——此刻还没有任何 admin_capability 行,然后执行回填 SQL。
    await adminDb.execute(BACKFILL_SQL_FOR_ORG(org))
  })
  afterAll(cleanup)

  it('纯 admin 拿到恰好 3 条默认权限', async () => {
    const rows = await adminDb
      .select({ capability: adminCapability.capability })
      .from(adminCapability)
      .where(inArray(adminCapability.userId, [adminId]))
    expect(new Set(rows.map((r) => r.capability))).toEqual(new Set(DEFAULT_ADMIN_CAPABILITIES))
    expect(rows).toHaveLength(3)
  })

  it('"admin,teacher" 多角色字符串同样命中(拆分后精确匹配 admin)', async () => {
    const rows = await adminDb
      .select({ capability: adminCapability.capability })
      .from(adminCapability)
      .where(inArray(adminCapability.userId, [hybridAdminTeacherId]))
    expect(new Set(rows.map((r) => r.capability))).toEqual(new Set(DEFAULT_ADMIN_CAPABILITIES))
  })

  it('"owner,admin" 同时持有两个角色——owner 的排除条件生效，不回填', async () => {
    const rows = await adminDb
      .select()
      .from(adminCapability)
      .where(inArray(adminCapability.userId, [hybridOwnerAdminId]))
    expect(rows).toEqual([])
  })

  it('纯 owner 不回填', async () => {
    const rows = await adminDb
      .select()
      .from(adminCapability)
      .where(inArray(adminCapability.userId, [ownerId]))
    expect(rows).toEqual([])
  })

  it('纯 teacher 不回填', async () => {
    const rows = await adminDb
      .select()
      .from(adminCapability)
      .where(inArray(adminCapability.userId, [teacherId]))
    expect(rows).toEqual([])
  })

  it('幂等：重跑一次不会产生重复行（ON CONFLICT DO NOTHING）', async () => {
    await adminDb.execute(BACKFILL_SQL_FOR_ORG(org))
    const rows = await adminDb
      .select()
      .from(adminCapability)
      .where(inArray(adminCapability.userId, [adminId]))
    expect(rows).toHaveLength(3)
  })
})
