import 'server-only'
import { notFound } from 'next/navigation'
import { AuthError, type AuthContext } from '@/auth/context'
import { isAdminRole } from '@/auth/roles'
import { hasAdminCapability, type AdminCapability } from '@/auth/admin-capabilities'

// M3.3：细颗粒权限只约束"持有 admin 角色、且不是 owner、且不是平台超管"的账号 —— owner 与超管
// 永远全通过(现状不变)，teacher/assistant/parent/student 完全不碰这套，他们的访问权来自
// member.role 本身的组织 RBAC(src/auth/permissions.ts)，跟 admin_capability 这张表无关。
function isCapabilityGated(ctx: AuthContext): boolean {
  if (ctx.isPlatformAdmin) return false
  if (!isAdminRole(ctx.role)) return false
  const roles = ctx.role.split(',').map((r) => r.trim())
  return !roles.includes('owner')
}

// 页面用这个——notFound() 是框架中断而不是抛错，不会撞上 dashboard/error.tsx 的 reset 循环
// (同 requirePagePermission 的 H9 理由)。放在既有 requirePagePermission 调用之后，只在组织
// RBAC 已经放行的前提下再收一层。
export async function requireAdminCapabilityPage(
  ctx: AuthContext,
  capability: AdminCapability,
): Promise<void> {
  if (!isCapabilityGated(ctx)) return
  if (!(await hasAdminCapability(ctx, ctx.userId, capability))) notFound()
}

// Server Action / 数据加载器用这个——抛 AuthError，调用方 catch 并转成 {ok:false} 数据返回
// (同 requirePermission 的既有约定)。
export async function requireAdminCapability(
  ctx: AuthContext,
  capability: AdminCapability,
): Promise<void> {
  if (!isCapabilityGated(ctx)) return
  if (!(await hasAdminCapability(ctx, ctx.userId, capability))) throw new AuthError('FORBIDDEN')
}

// 纯布尔查询，给"同一块 UI 里既要渲染又要写"的场景用——比如班级名单组件要在渲染阶段就知道
// 是否该显示只读态，而不是等用户点了按钮才用 requireAdminCapability 抛错。不要在这里再查
// 一次 org RBAC：调用方已经在查 can()/requirePermission，这里只补 M3 那一层细颗粒权限。
// 与 requireAdminCapability 共享同一个 isCapabilityGated 短路和 hasAdminCapability 查询，
// 两者不会出现逻辑分歧，唯一差异是放行/拒绝的呈现方式。
export async function canAdminCapability(
  ctx: AuthContext,
  capability: AdminCapability,
): Promise<boolean> {
  if (!isCapabilityGated(ctx)) return true
  return hasAdminCapability(ctx, ctx.userId, capability)
}
