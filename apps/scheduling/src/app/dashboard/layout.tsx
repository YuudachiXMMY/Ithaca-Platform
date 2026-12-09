import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getAuthContext } from '@/auth/context'
import { can } from '@/auth/authorize'
import { isPortalRole } from '@/auth/portal'
import { unreadCountForUserCore } from '@/lib/notification-core'
import { AppShell } from '@/components/shell/app-shell'
import { AccountButton } from '@/components/shell/account-button'
import { ImpersonationBanner } from '@/components/shell/impersonation-banner'
import { buildDashboardNav } from './_nav/nav-items'

// UX-level guard ONLY. Real authorization is re-checked in every Server Action /
// Route Handler / data fetch via requireAuthContext() + requirePermission().
// Role gate: parent/student belong in /portal, never the staff dashboard. Without this, a portal
// user could reach any /dashboard/* route whose permission verb they happen to hold — e.g.
// /dashboard/reschedule, gated on rescheduleRequest:['list'] which parent/student also carry for
// their OWN /portal/reschedule view, exposing the tenant-wide request queue. Mirrors PortalLayout's
// symmetric `if (!isPortalRole) redirect('/dashboard')`.
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/login')
  if (isPortalRole(ctx.role)) redirect('/portal')

  // Only managers (owner/admin) or the platform super admin get the 用户管理 nav item — teacher/assistant
  // are redirected out of /dashboard/users, so showing them the link would be a dead end. NavLinks is a
  // Client Component with no ctx, so the decision is computed here and passed as a serializable prop.
  const canManageUsers = can(ctx.role, { member: ['create'] }) || ctx.isPlatformAdmin
  // Unread badge for the 通知 nav item. Cheap at single-tutor scale; recomputed each render and
  // refreshed by revalidatePath('/dashboard/notifications') after a mark-read.
  const unreadCount = await unreadCountForUserCore(ctx)
  // 官网运营控制台(/dashboard/site)仅平台超管可进 —— 同一个判断同时决定导航项是否出现,
  // 免得普通管理员看到一个点进去就被弹回 /dashboard 的死链。安全边界在 requireSiteAdmin()。
  const canManageSite = ctx.isPlatformAdmin

  const nav = buildDashboardNav({ canManageUsers, canManageSite, unreadCount })

  // M4: ctx.impersonatedBy 非空 = 当前会话是超管从 Access 页代登来的(Better Auth admin 插件的
  // session.impersonatedBy)。横条要一直显示，不管代登进来的人在 /dashboard 哪个子页面——
  // 这是防呆，不是便利功能，所以放在 layout 这一层而不是某个具体页面里。名字从
  // ctx.impersonatedUserName 拿(src/auth/context.ts 已经顺手带出 session.user.name)，不在
  // 这里裸查 user 表 —— 这个文件不在 scripts/check-tenant-db-access.ts 的 ALLOWLIST 里。
  const impersonating = Boolean(ctx.impersonatedBy)

  return (
    <AppShell nav={nav} title="课程排课系统" accountSlot={<AccountButton />}>
      {impersonating && <ImpersonationBanner targetName={ctx.impersonatedUserName ?? ctx.userId} />}
      {children}
    </AppShell>
  )
}
