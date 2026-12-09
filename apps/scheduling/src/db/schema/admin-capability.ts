import { pgTable, text, index, uniqueIndex } from 'drizzle-orm/pg-core'
import { primaryId, tenantId, createdAt } from './_helpers'
import { adminCapabilityKind } from './enums'

// M3: 管理员细颗粒权限 —— 每行是"这个管理员被授予了这一项能力"。只对持有 admin 角色、但不是
// 超管(ctx.isPlatformAdmin)的账号生效；owner 与超管永远全通过，不查这张表(见
// src/auth/admin-capabilities.ts 的 hasAdminCapability)。userId 是 Better Auth user.id —— 跟
// push_subscription/portal_link 一样，裸 text 不带 FK(auth-owned，forTenant 管不到跨 schema 的
// user 表)。
export const adminCapability = pgTable(
  'admin_capability',
  {
    id: primaryId(),
    tenantId: tenantId(),
    userId: text('user_id').notNull(),
    // R3 review：改用 pgEnum（原来是裸 text），值必须和 src/auth/admin-capabilities.ts 的
    // ADMIN_CAPABILITIES 手动保持同步。
    capability: adminCapabilityKind('capability').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('uq_admin_capability_tenant_user_cap').on(t.tenantId, t.userId, t.capability),
    index('idx_admin_capability_tenant_user').on(t.tenantId, t.userId),
  ],
)
