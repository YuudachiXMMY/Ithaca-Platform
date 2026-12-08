import 'server-only'
import { desc } from 'drizzle-orm'
import { forTenant } from '@/db/tenant'
import { accessAuditLog } from '@/db/schema'
import type { AuthContext } from '@/auth/context'

// M5: Access 页的访问变更审计日志 —— 非合规级审计(没有留存期策略、没有防篡改保证)，
// 定位是"运营可追溯"，不是法律意义上的审计日志。只记两类事件：细颗粒权限变更(access-actions.ts
// 的 updateAdminCapabilities)、代登开始/结束(impersonate-actions.ts)。没有覆盖
// deactivateStaff/reactivateStaff ——那两个 action 同时服务教师 tab 和 Access 页，把审计加在
// 那一层会连带记录"教师停用"这类跟"访问权限"关系不大的事件，范围会不受控地扩大，所以留给
// 以后单独决定要不要做。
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
export async function logAccessChange(
  ctx: AuthContext,
  args: {
    actorUserId?: string
    targetUserId: string
    action: AccessAuditAction
    detail?: string | null
  },
): Promise<void> {
  await forTenant(ctx).insert(accessAuditLog, {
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
  return rows.map((r) => ({ ...r, action: r.action as AccessAuditAction }))
}
