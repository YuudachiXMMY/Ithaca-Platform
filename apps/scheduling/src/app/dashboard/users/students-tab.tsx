import { requireAuthContext } from '@/auth/context'
import { can, requirePermission } from '@/auth/authorize'
import { hasRole } from '@/auth/roles'
import { env } from '@/env'
import { listStudents } from '../students/actions'
import { getActiveShare } from '../students/share-data'
import StudentForm from '../students/student-form'
import StudentRestore from '../students/student-restore'
import ExportPanel from '../students/export-panel'
import PortalAccountForm from '../students/portal-account-form'
import { listPortalUsers } from './data'
import { LinkControl, UnlinkButton } from './link-control'
import ResetPasswordControl from './reset-password-control'
import AccountNotes from './account-notes'
import { formatDateTime } from '@/lib/format-datetime'
import { Heading } from '@/components/ui/heading'
import { Badge } from '@/components/ui/badge'

// Students tab of /dashboard/users — the former /dashboard/students page, moved here verbatim, plus a
// per-student "关联账号" row (assign an existing portal account to this student, or unlink one). The
// <h2>学生</h2> heading is preserved so the existing students e2e heading assertion stays green.
export default async function StudentsTab() {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { student: ['list'] })
  const students = await listStudents()
  const active = students.filter((s) => s.status !== 'archived')
  const archived = students.filter((s) => s.status === 'archived')
  const shares = await Promise.all(active.map((s) => getActiveShare(ctx, s.id)))
  const shareByStudent = new Map(active.map((s, i) => [s.id, shares[i]]))

  // Only org managers may manage portal-account links; teacher/assistant see students but no link UI.
  const canManageUsers = can(ctx.role, { member: ['create'] })
  const portalUsers = canManageUsers ? await listPortalUsers(ctx) : []
  // Invert into studentId → linked accounts, and keep the full account list for the assign picker.
  const linkedByStudent = new Map<string, { userId: string; name: string; role: string }[]>()
  for (const u of portalUsers) {
    for (const s of u.students) {
      const arr = linkedByStudent.get(s.id) ?? []
      arr.push({ userId: u.userId, name: u.name, role: u.role })
      linkedByStudent.set(s.id, arr)
    }
  }
  // 学生门户账号「合二为一」到在读学生：不再有顶部独立账号列表，每个在读学生行内直接显示其 student-kind
  // 登录状态（已开通 → 邮箱 + 重置密码；未开通 → 开通入口）。comma-multi aware：'parent,student' 账号也算。
  const activeIds = new Set(active.map((s) => s.id))
  const studentAccounts = portalUsers.filter((u) => hasRole(u.role, 'student'))
  const studentLoginsByStudent = new Map<
    string,
    { userId: string; name: string; email: string }[]
  >()
  for (const u of studentAccounts) {
    for (const s of u.students) {
      if (!activeIds.has(s.id)) continue // 归档/其他学生不在活跃列表，跳过（避免挂错行）
      const arr = studentLoginsByStudent.get(s.id) ?? []
      arr.push({ userId: u.userId, name: u.name, email: u.email })
      studentLoginsByStudent.set(s.id, arr)
    }
  }
  // 兜底：role=student 但未关联任何在读学生的孤立账号（可经家长 tab 的 UserForm 直接建出，无学生行可挂靠）。
  // 仅在非空时渲染 —— 保住其唯一的管理入口（改密），不是与学生行冗余的并列表。
  const orphanStudentAccounts = studentAccounts.filter(
    (u) => !u.students.some((s) => activeIds.has(s.id)),
  )

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <Heading level={2}>学生</Heading>
      </div>
      <StudentForm />
      <div className="flex flex-col gap-2">
        <h3 className="text-ink-muted text-sm font-medium tabular-nums">
          在读学生（{active.length}）
        </h3>
        <ul className="divide-line border-line divide-y rounded-md border">
          {active.length === 0 && (
            <li className="text-ink-subtle px-4 py-8 text-center text-sm">暂无学生</li>
          )}
          {active.map((s) => {
            const linked = linkedByStudent.get(s.id) ?? []
            const linkedIds = new Set(linked.map((l) => l.userId))
            const assignable = portalUsers
              .filter((u) => !linkedIds.has(u.userId))
              .map((u) => ({ value: u.userId, label: `${u.name}（${u.role}）` }))
            return (
              <li key={s.id} className="flex flex-col gap-3 px-4 py-3">
                <div className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{s.name}</span>
                    <span className="text-ink-subtle text-xs">
                      {s.schoolGrade ?? '—'} · 微信 {s.parentWechat ?? '—'}
                    </span>
                    <span className="text-ink-subtle text-xs">
                      创建于 {formatDateTime(s.createdAt)} · 最近修改 {formatDateTime(s.updatedAt)}
                    </span>
                  </div>
                  <StudentForm student={s} />
                </div>
                <AccountNotes target={{ kind: 'student', id: s.id }} note={s.notes} />
                <ExportPanel
                  studentId={s.id}
                  token={shareByStudent.get(s.id)?.token ?? null}
                  shareOrigin={env.NEXT_PUBLIC_APP_URL}
                />
                {/* 学生登录（合并视图）：已开通→邮箱+重置密码；未开通→固定 student 的开通入口。 */}
                {canManageUsers &&
                  (() => {
                    const logins = studentLoginsByStudent.get(s.id) ?? []
                    if (logins.length === 0) {
                      return (
                        <div className="text-ink-subtle flex flex-wrap items-center gap-2 text-xs">
                          <span>学生登录：未开通</span>
                          <PortalAccountForm
                            studentId={s.id}
                            studentName={s.name}
                            fixedKind="student"
                            buttonLabel="开通学生门户账号"
                          />
                        </div>
                      )
                    }
                    return (
                      <div className="text-ink-subtle flex flex-col gap-1.5 text-xs">
                        {logins.map((l) => (
                          <div key={l.userId} className="flex flex-wrap items-center gap-2">
                            <span>
                              学生登录：
                              <span className="text-ink-muted font-mono">{l.email}</span>
                            </span>
                            <ResetPasswordControl targetUserId={l.userId} />
                          </div>
                        ))}
                      </div>
                    )
                  })()}
                {canManageUsers && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-ink-subtle text-xs">
                      关联账号
                      {linked.length === 0 && <span className="text-ink-subtle">：暂无</span>}
                    </span>
                    {linked.length > 0 && (
                      <ul className="flex flex-wrap gap-2">
                        {linked.map((l) => (
                          <li key={l.userId}>
                            <Badge>
                              <span>
                                {l.name}（{l.role}）
                              </span>
                              <UnlinkButton userId={l.userId} studentId={s.id} />
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    )}
                    <LinkControl
                      label="关联家长/学生账号…"
                      options={assignable}
                      fixedStudentId={s.id}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
      {canManageUsers && orphanStudentAccounts.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-ink-muted text-sm font-medium tabular-nums">
            未关联学生的学生账号（{orphanStudentAccounts.length}）
          </h3>
          <ul className="divide-line border-line divide-y rounded-md border">
            {orphanStudentAccounts.map((u) => (
              <li
                key={u.userId}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div className="flex flex-col">
                  <span className="text-sm font-medium">
                    {u.name} <span className="text-ink-subtle text-xs font-normal">{u.role}</span>
                  </span>
                  <span className="text-ink-subtle font-mono text-xs">{u.email}</span>
                  <span className="text-ink-subtle text-xs">
                    尚未关联任何在读学生，可在上方学生条目「关联家长/学生账号」中关联
                  </span>
                </div>
                <ResetPasswordControl targetUserId={u.userId} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {archived.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-ink-muted text-sm font-medium tabular-nums">
            已归档（{archived.length}）
          </h3>
          <ul className="divide-line border-line divide-y rounded-md border">
            {archived.map((s) => (
              <li
                key={s.id}
                className="text-ink-subtle flex items-center justify-between px-4 py-3 text-sm"
              >
                <span>{s.name}</span>
                <StudentRestore studentId={s.id} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
