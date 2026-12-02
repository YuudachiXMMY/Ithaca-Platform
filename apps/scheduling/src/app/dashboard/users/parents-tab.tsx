import { requireAuthContext } from '@/auth/context'
import { requirePermission } from '@/auth/authorize'
import { listStudents } from '../students/actions'
import { listPortalUsers } from './data'
import UserForm from './user-form'
import { LinkControl, UnlinkButton } from './link-control'
import ResetPasswordControl from './reset-password-control'
import AccountInfoForm from './account-info-form'
import AccountNotes from './account-notes'
import { formatDateTime } from '@/lib/format-datetime'
import { Badge } from '@/components/ui/badge'

// 家长 tab of /dashboard/users — manage PARENT portal accounts and their student links. Student-role logins
// live on the 学生 tab now (kind:'parent' filter), fixing the bug where a pure-student account leaked in
// here. Defence-in-depth: even though the page hides this tab for non-managers, we re-check the permission
// here so a direct ?tab=parents hit can never reach the data. Owner/admin only.
export default async function ParentsTab() {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { member: ['create'] })
  const [users, students] = await Promise.all([
    listPortalUsers(ctx, { kind: 'parent' }),
    listStudents(),
  ])
  const activeStudents = students.filter((s) => s.status !== 'archived')

  return (
    <section className="flex flex-col gap-6">
      <UserForm />
      <div className="flex flex-col gap-2">
        <h3 className="text-ink-muted text-sm font-medium tabular-nums">
          门户账号（{users.length}）
        </h3>
        <ul className="divide-line border-line divide-y rounded-md border">
          {users.length === 0 && (
            <li className="text-ink-subtle px-4 py-8 text-center text-sm">暂无门户账号</li>
          )}
          {users.map((u) => {
            const linkedIds = new Set(u.students.map((s) => s.id))
            const assignable = activeStudents
              .filter((s) => !linkedIds.has(s.id))
              .map((s) => ({ value: s.id, label: s.name }))
            return (
              <li key={u.userId} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">
                      {u.name} <span className="text-ink-subtle text-xs font-normal">{u.role}</span>
                    </span>
                    <span className="text-ink-subtle font-mono text-xs">{u.email}</span>
                    <span className="text-ink-subtle text-xs">
                      创建于 {formatDateTime(u.createdAt)} · 最近修改 {formatDateTime(u.updatedAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <AccountInfoForm userId={u.userId} name={u.name} email={u.email} />
                    <ResetPasswordControl targetUserId={u.userId} />
                  </div>
                </div>
                <AccountNotes target={{ kind: 'user', id: u.userId }} note={u.notes} />
                <div className="flex flex-col gap-1.5">
                  <span className="text-ink-subtle text-xs">
                    关联学生
                    {u.students.length === 0 && <span className="text-ink-subtle">：暂无</span>}
                  </span>
                  {u.students.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                      {u.students.map((s) => (
                        <li key={s.id}>
                          <Badge>
                            <span>{s.name}</span>
                            <UnlinkButton userId={u.userId} studentId={s.id} />
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                  <LinkControl label="关联学生…" options={assignable} fixedUserId={u.userId} />
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
