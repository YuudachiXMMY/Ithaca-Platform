import Link from 'next/link'
import { requireAuthContext } from '@/auth/context'
import { requirePermission } from '@/auth/authorize'
import { isSuperAdmin } from '@/auth/staff-authz'
import { isAdminRole, roleLabel } from '@/auth/roles'
import { listStaff } from './data'
import { exportAdmins } from './staff-actions'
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

// 管理员 tab of /dashboard/users — owner/admin accounts, 纯只读目录。
//
// M3.4：新建/改角色/停用/重置密码/备注/细颗粒权限全部搬到 /dashboard/users/access(仅超管
// 可见)。这里不再区分"超管能写、普通 admin 只读"——因为现在谁都不能从这个 tab 写，写入入口
// 只有一个，就是 Access 页，访问权限本身已经在那个页面做了超管门槛。
export default async function AdminsTab({ filters }: { filters: PeopleFilters }) {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { member: ['create'] })
  const isSuper = isSuperAdmin(ctx)
  const staff = await listStaff(ctx)
  const allAdmins = staff.filter((s) => isAdminRole(s.role)) // owner / admin only

  const matched = filterByQuery(allAdmins, filters.q, (s) => `${s.name} ${s.email}`)
  const scoped = filterByActiveStatus(matched, filters.status, (s) => s.banned)
  const { rows: admins, pagination } = paginateRows(scoped, filters.pageQuery)
  const query = peopleQuery('admins', filters)

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-ink-subtle text-xs">
          管理员账号的新建 / 改角色 / 停用 / 权限都在「访问权限」页完成，此处只读。
          {isSuper && (
            <Link
              href="/dashboard/users/access"
              className="text-brand ml-2 underline underline-offset-4"
            >
              前往访问权限 →
            </Link>
          )}
        </p>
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
          {admins.map((s) => (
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
            </li>
          ))}
        </ul>
        <PaginationNav basePath="/dashboard/users" pagination={pagination} query={query} />
      </div>
    </section>
  )
}
