import { requireAuthContext } from '@/auth/context'
import { requirePermission } from '@/auth/authorize'
import { isSuperAdmin } from '@/auth/staff-authz'
import { isAdminRole, roleLabel } from '@/auth/roles'
import { listStaff } from './data'
import StaffForm from './staff-form'
import { StaffRoleControl, StaffActiveToggle } from './staff-controls'
import ResetPasswordControl from './reset-password-control'
import AccountInfoForm from './account-info-form'
import AccountNotes from './account-notes'
import { exportAdmins } from './staff-actions'
import type { CreateStaffInput } from '@/auth/staff'
import { formatDateTime } from '@/lib/format-datetime'
import { Badge } from '@/components/ui/badge'
import ExportButton from '@/components/ui/export-button'
import PaginationNav from '@/components/ui/pagination-nav'
import { PeopleFilterBar } from './people-filter-bar'
import {
  filterByQuery,
  filterByActiveStatus,
  paginateRows,
  peopleQuery,
  type PeopleFilters,
} from './people-list'

// 管理员 tab of /dashboard/users — owner/admin accounts. Visible to every org manager, but WRITE controls
// render ONLY for a super admin — a regular admin sees admins strictly read-only (the "普通 admin 对 admin
// 只读" requirement). The Server Action + core (assertCanManageRole) enforce the exact same rule, so a
// hand-rolled request cannot bypass the hidden UI.
//
// M3.4(后续里程碑)会把这些写入控件搬到独立的 Access 页，此处改为纯只读目录 —— 现在先只做
// M0 的搜索/筛选/分页/导出对齐，写入能力维持现状不动。
export default async function AdminsTab({ filters }: { filters: PeopleFilters }) {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { member: ['create'] })
  const isSuper = isSuperAdmin(ctx)
  const staff = await listStaff(ctx)
  const allAdmins = staff.filter((s) => isAdminRole(s.role)) // owner / admin only

  const assignable = ['admin', 'teacher', 'assistant'].map((r) => ({
    value: r,
    label: roleLabel(r),
  }))
  const createRoles: { value: CreateStaffInput['role']; label: string }[] = [
    { value: 'admin', label: roleLabel('admin') },
  ]

  const matched = filterByQuery(allAdmins, filters.q, (s) => `${s.name} ${s.email}`)
  const scoped = filterByActiveStatus(matched, filters.status, (s) => s.banned)
  const { rows: admins, pagination } = paginateRows(scoped, filters.pageQuery)
  const query = peopleQuery('admins', filters)

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {isSuper ? (
          <StaffForm roleOptions={createRoles} />
        ) : (
          <p className="text-ink-subtle text-xs">
            管理员账号仅超级管理员可创建 / 修改 / 停用；此处只读。
          </p>
        )}
        <ExportButton fetchRows={exportAdmins} label="导出 CSV" />
      </div>
      <PeopleFilterBar tab="admins" q={filters.q} status={filters.status} />
      <div className="flex flex-col gap-2">
        <h3 className="text-ink-muted text-sm font-medium tabular-nums">
          管理员（{pagination.total}）
        </h3>
        <ul className="divide-line border-line divide-y rounded-md border">
          {admins.length === 0 && (
            <li className="text-ink-subtle px-4 py-8 text-center text-sm">
              {filters.q || filters.status !== 'active' ? '没有匹配的管理员账号' : '暂无管理员账号'}
            </li>
          )}
          {admins.map((s) => {
            const isSelf = s.userId === ctx.userId
            const isOwner = s.role
              .split(',')
              .map((r) => r.trim())
              .includes('owner')
            // Write controls: super admin only, and never on the owner row or on yourself — the last-owner
            // guard (role/deactivate cores) and the self guards (setStaffRoleCore / deactivateStaffCore /
            // resetUserPasswordCore all reject a self target) would reject those anyway, so hide them to
            // keep UI == capability.
            const showControls = isSuper && !isOwner && !isSelf
            return (
              <li
                key={s.userId}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div className="flex flex-col">
                  <span className="text-sm font-medium">
                    {s.name}{' '}
                    <span className="text-ink-subtle text-xs font-normal">{roleLabel(s.role)}</span>{' '}
                    {s.banned && <Badge tone="critical">已停用</Badge>}
                  </span>
                  <span className="text-ink-subtle font-mono text-xs">{s.email}</span>
                  <span className="text-ink-subtle text-xs">
                    创建于 {formatDateTime(s.createdAt)} · 最近修改 {formatDateTime(s.updatedAt)}
                  </span>
                </div>
                {showControls && (
                  <div className="flex flex-wrap items-center gap-2">
                    <AccountInfoForm userId={s.userId} name={s.name} email={s.email} />
                    <StaffRoleControl userId={s.userId} currentRole={s.role} options={assignable} />
                    <StaffActiveToggle userId={s.userId} banned={s.banned} />
                    <ResetPasswordControl targetUserId={s.userId} />
                  </div>
                )}
                {showControls && (
                  <AccountNotes target={{ kind: 'user', id: s.userId }} note={s.notes} />
                )}
              </li>
            )
          })}
        </ul>
        <PaginationNav basePath="/dashboard/users" pagination={pagination} query={query} />
      </div>
    </section>
  )
}
