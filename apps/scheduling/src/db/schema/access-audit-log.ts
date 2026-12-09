import { pgTable, text, index } from 'drizzle-orm/pg-core'
import { primaryId, tenantId, createdAt } from './_helpers'
import { accessAuditAction } from './enums'

// M5: 访问变更审计日志 —— 记录 Access 页上发生的权限/代登变更，谁对谁做了什么。非合规级审计
// (没有留存期策略、没有防篡改保证)，定位是"运营可追溯"，不是法律意义上的审计日志。
// actorUserId/targetUserId 同 admin_capability，裸 text 不带 FK(auth-owned，forTenant 管不到)。
export const accessAuditLog = pgTable(
  'access_audit_log',
  {
    id: primaryId(),
    tenantId: tenantId(),
    actorUserId: text('actor_user_id').notNull(),
    targetUserId: text('target_user_id').notNull(),
    // R3 review：改用 pgEnum（原来是裸 text），值必须和 src/auth/access-audit.ts 的
    // ACCESS_AUDIT_ACTIONS 手动保持同步。
    action: accessAuditAction('action').notNull(),
    detail: text('detail'),
    createdAt: createdAt(),
  },
  (t) => [index('idx_access_audit_log_tenant_created').on(t.tenantId, t.createdAt)],
)
