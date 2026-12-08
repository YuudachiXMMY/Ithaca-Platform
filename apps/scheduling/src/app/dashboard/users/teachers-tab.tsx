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
import { exportTeachers } from './staff-actions'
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

// 教师 tab of /dashboard/users — teacher/assistant staff accounts. Defence-in-depth: the page already
// gates admin+, but we re-check member:create here so a direct hit still can't reach the data. Any org
// manager (owner/admin) may create / re-role / deactivate these non-admin accounts; a super admin also
// gets an 管理员 option in the role picker (which moves the row into the 管理员 tab).
export default async function TeachersTab({ filters }: { filters: PeopleFilters }) {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { member: ['create'] })
  const isSuper = isSuperAdmin(ctx)
  const staff = await listStaff(ctx)
  const allTeachers = staff.filter((s) => !isAdminRole(s.role)) // teacher / assistant only

  const createRoles: { value: CreateStaffInput['role']; label: string }[] = [
    { value: 'teacher', label: roleLabel('teacher') },
    { value: 'assistant', label: roleLabel('assistant') },
  ]
  // Roles the actor may ASSIGN via the row picker. owner is seed-only and never offered; admin only for a
  // super admin (a regular admin's setStaffRole to 'admin' is refused by assertCanManageRole anyway).
  const assignable = (isSuper ? ['admin', 'teacher', 'assistant'] : ['teacher', 'assistant']).map(
    (r) => ({ value: r, label: roleLabel(r) }),
  )

  const matched = filterByQuery(allTeachers, filters.q, (s) => `${s.name} ${s.email}`)
  const scoped = filterByActiveStatus(matched, filters.status, (s) => s.banned)
  const { rows: teachers, pagination } = paginateRows(scoped, filters.pageQuery)
  const query = peopleQuery('teachers', filters)

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StaffForm roleOptions={createRoles} />
        <ExportButton fetchRows={exportTeachers} label="导出 CSV" />
      </div>
      <PeopleFilterBar tab="teachers" q={filters.q} status={filters.status} />
      <div className="flex flex-col gap-2">
        <h3 className="text-ink-muted text-sm font-medium tabular-nums">
          教师 / 助教（{pagination.total}）
        </h3>
        <ul className="divide-line border-line divide-y rounded-md border">
          {teachers.length === 0 && (
            <li className="text-ink-subtle px-4 py-8 text-center text-sm">
              {filters.q || filters.status !== 'active' ? '没有匹配的教师账号' : '暂无教师账号'}
            </li>
          )}
          {teachers.map((s) => {
            const isSelf = s.userId === ctx.userId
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
                {!isSelf && (
                  <div className="flex flex-wrap items-center gap-2">
                    <AccountInfoForm userId={s.userId} name={s.name} email={s.email} />
                    <StaffRoleControl userId={s.userId} currentRole={s.role} options={assignable} />
                    <StaffActiveToggle userId={s.userId} banned={s.banned} />
                    <ResetPasswordControl targetUserId={s.userId} />
                  </div>
                )}
                {!isSelf && <AccountNotes target={{ kind: 'user', id: s.userId }} note={s.notes} />}
              </li>
            )
          })}
        </ul>
        <PaginationNav basePath="/dashboard/users" pagination={pagination} query={query} />
      </div>
    </section>
  )
}
