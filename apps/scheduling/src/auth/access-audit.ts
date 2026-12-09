import 'server-only'
import { desc } from 'drizzle-orm'
import { forTenant, type TenantExecutor } from '@/db/tenant'
import { accessAuditLog } from '@/db/schema'
import type { AuthContext } from '@/auth/context'

// M5: Access 页的访问变更审计日志 —— 非合规级审计(没有留存期策略、没有防篡改保证)，
// 定位是"运营可追溯"，不是法律意义上的审计日志。只记两类事件：细颗粒权限变更(access-actions.ts
// 的 updateAdminCapabilities)、代登开始/结束(impersonate-actions.ts)。没有覆盖
// deactivateStaff/reactivateStaff —— 那两个 action 同时服务教师 tab(staff-controls.tsx)和
// 家长/学生门户账号的启用停用(portal-active-toggle.tsx)，覆盖面比"访问权限变更"广得多，把审计
// 加在那一层会连带记录大量跟"访问权限"关系不大的事件，范围会不受控地扩大，所以留给以后单独
// 决定要不要做。（M3.4 之后管理员 tab 本身已经变成纯只读，不再调用这两个 action —— 这条注释
// 原先写的"同时服务...Access 页"已经过时，更新为实际仍在调用它们的两处。）
export const ACCESS_AUDIT_ACTIONS = [
  'update_capabilities',
  'impersonate',
  'stop_impersonate',
] as const
export type AccessAuditAction = (typeof ACCESS_AUDIT_ACTIONS)[number]

export type AccessAuditEntry = {
  id: string
  actorUserId: string
  targetUserId: string
  action: AccessAuditAction
  detail: string | null
  createdAt: Date
}

// actorUserId 默认取 ctx.userId，但代登结束(stopImpersonating)时 ctx 本身就是"被代登者"的
// 身份(ctx.userId === 目标)，真正的操作者是 ctx.impersonatedBy —— 调用方此时显式传入
// actorUserId 覆盖默认值，而不是在这里猜。
// R3 review (orch-review PR#41)：可选的 exec —— 调用方传 db.transaction 里的 tx，就能让这条
// 审计写入和旁边真正的状态变更(admin-capabilities.ts 的 setAdminCapabilities 等)落进同一个
// 事务，失败时一起回滚。代登(impersonate-actions.ts)不走这条路——那里的"状态变更"是 Better
// Auth 的会话切换，不在我们的 Postgres 事务里，没法原子化，所以代登路径改成审计失败不影响
// 主流程返回值，而不是指望事务回滚。
export async function logAccessChange(
  ctx: AuthContext,
  args: {
    actorUserId?: string
    targetUserId: string
    action: AccessAuditAction
    detail?: string | null
  },
  exec?: TenantExecutor,
): Promise<void> {
  await forTenant(ctx, exec).insert(accessAuditLog, {
    actorUserId: args.actorUserId ?? ctx.userId,
    targetUserId: args.targetUserId,
    action: args.action,
    detail: args.detail ?? null,
  })
}

export async function listRecentAccessAudit(
  ctx: AuthContext,
  limit = 20,
): Promise<AccessAuditEntry[]> {
  const rows = await forTenant(ctx)
    .select(accessAuditLog)
    .orderBy(desc(accessAuditLog.createdAt))
    .limit(limit)
  // R3 review：action 列已经是 pgEnum（迁移 0032），不再需要 unsafe 的 `as` 断言。
  return rows
}
