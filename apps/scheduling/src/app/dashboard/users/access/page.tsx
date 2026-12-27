import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getAuthContext } from '@/auth/context'
import { isSuperAdmin } from '@/auth/staff-authz'
import { isAdminRole, roleLabel } from '@/auth/roles'
import { listStaff } from '../data'
import { listAdminCapabilities } from '@/auth/admin-capabilities'
import StaffForm from '../staff-form'
import { StaffRoleControl, StaffActiveToggle } from '../staff-controls'
import ResetPasswordControl from '../reset-password-control'
import AccountInfoForm from '../account-info-form'
import AccountNotes from '../account-notes'
import { AccessCapabilityEditor } from '../access-capability-editor'
import { ImpersonateControl } from '../impersonate-control'
import { listRecentAccessAudit, ACCESS_AUDIT_ACTIONS } from '@/auth/access-audit'
import { formatDateTime } from '@/lib/format-datetime'
import { Heading } from '@/components/ui/heading'
import { Badge } from '@/components/ui/badge'
import { Panel } from '@/components/ui/panel'

const AUDIT_ACTION_LABEL: Record<(typeof ACCESS_AUDIT_ACTIONS)[number], string> = {
  update_capabilities: '调整权限',
  impersonate: '开始代登预览',
  stop_impersonate: '退出代登预览',
  deactivate_staff: '停用账号',
  reactivate_staff: '启用账号',
}

// M3.2: 管理员细颗粒权限管理，仅超管(ctx.isPlatformAdmin)可见 —— 跟 /dashboard/site 的
// SiteAdminLayout 同一套两层门：这里是页面级的快速弹出门(非超管直接回 /dashboard/users)，
// 真正的安全边界在 access-actions.ts 的 isSuperAdmin 检查(手搓的 Server Action 请求不会经过
// 这个页面)。用 getAuthContext() 而不是 requireAuthContext()：未登录时该走 /login(由
// proxy.ts 的 /dashboard/* 守卫兜)，而不是抛一个会撞上错误边界的 AuthError。
export default async function AccessPage() {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/login')
  if (!isSuperAdmin(ctx)) redirect('/dashboard/users')

  const staff = await listStaff(ctx)
  // owner 不在这张面板里管——跟 admins-tab.tsx 的既有规则一致：owner 是初始化专用角色，这个
  // 面板只管"持有 admin 角色、但不是超管"的常规管理员。
  const admins = staff.filter(
    (s) =>
      isAdminRole(s.role) &&
      !s.role
        .split(',')
        .map((r) => r.trim())
        .includes('owner'),
  )
  const capabilitiesByUser = new Map(
    await Promise.all(
      admins.map(async (s) => [s.userId, await listAdminCapabilities(ctx, s.userId)] as const),
    ),
  )
  // M3.4: 管理员的角色改派(StaffRoleControl)只提供 admin/teacher/assistant——owner 是初始化
  // 专用角色，这个面板的访问者本身就是超管，所以不用像 teachers-tab 那样按 isSuper 分支。
  const assignable = ['admin', 'teacher', 'assistant'].map((r) => ({
    value: r,
    label: roleLabel(r),
  }))
  // M5：最近的访问变更记录。actor/target 的显示名从全量 staff(含 owner)里查，日志里出现的
  // userId 不保证都在上面过滤出的 admins 列表里(比如 owner 作为 actor)。
  const auditEntries = await listRecentAccessAudit(ctx)
  const nameById = new Map(staff.map((s) => [s.userId, s.name]))

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-4">
        <Heading level={2}>访问权限</Heading>
        <Link href="/dashboard/users" className="text-brand text-sm underline underline-offset-4">
          返回用户管理
        </Link>
      </div>
      <p className="text-ink-subtle text-sm">
        管理每个常规管理员(admin)能操作哪些业务模块。owner 与超管不受这张表约束，始终全通过。
      </p>
      <StaffForm roleOptions={[{ value: 'admin', label: roleLabel('admin') }]} />
      <div className="flex flex-col gap-2">
        <h3 className="text-ink-muted text-sm font-medium tabular-nums">
          管理员（{admins.length}）
        </h3>
        <ul className="divide-line border-line divide-y rounded-md border">
          {admins.length === 0 && (
            <li className="text-ink-subtle px-4 py-8 text-center text-sm">暂无常规管理员账号</li>
          )}
          {admins.map((s) => {
            const isSelf = s.userId === ctx.userId
            return (
              <li key={s.userId} className="flex flex-col gap-3 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">
                      {s.name} {s.banned && <Badge tone="critical">已停用</Badge>}
                    </span>
                    <span className="text-ink-subtle font-mono text-xs">{s.email}</span>
                    <span className="text-ink-subtle text-xs">
                      创建于 {formatDateTime(s.createdAt)} · 最近修改 {formatDateTime(s.updatedAt)}
                    </span>
                  </div>
                  {!isSelf && (
                    <div className="flex flex-wrap items-center gap-2">
                      <AccountInfoForm userId={s.userId} name={s.name} email={s.email} />
                      <StaffRoleControl
                        userId={s.userId}
                        currentRole={s.role}
                        options={assignable}
                      />
                      <StaffActiveToggle userId={s.userId} banned={s.banned} />
                      <ResetPasswordControl targetUserId={s.userId} />
                      {!s.banned && <ImpersonateControl userId={s.userId} />}
                    </div>
                  )}
                </div>
                {!isSelf && <AccountNotes target={{ kind: 'user', id: s.userId }} note={s.notes} />}
                {!isSelf && (
                  <AccessCapabilityEditor
                    userId={s.userId}
                    initialCapabilities={capabilitiesByUser.get(s.userId) ?? []}
                  />
                )}
              </li>
            )
          })}
        </ul>
      </div>
      <Panel className="p-5">
        <h3 className="text-ink-muted mb-3 text-sm font-medium">最近的访问变更</h3>
        <p className="text-ink-subtle mb-3 text-xs">
          非合规级审计记录，没有留存期策略，仅供运营自查。
        </p>
        {auditEntries.length === 0 ? (
          <p className="text-ink-subtle text-sm">暂无记录</p>
        ) : (
          <ul className="divide-line divide-y text-sm">
            {auditEntries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <strong className="font-medium">
                    {nameById.get(e.actorUserId) ?? e.actorUserId}
                  </strong>
                  {' 对 '}
                  <strong className="font-medium">
                    {nameById.get(e.targetUserId) ?? e.targetUserId}
                  </strong>{' '}
                  {AUDIT_ACTION_LABEL[e.action]}
                  {e.detail && <span className="text-ink-subtle">（{e.detail}）</span>}
                </span>
                <span className="text-ink-subtle text-xs">{formatDateTime(e.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </section>
  )
}
