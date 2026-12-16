import Link from 'next/link'
import { BookOpen } from 'lucide-react'
import { requireAuthContext } from '@/auth/context'
import { requirePagePermission, can } from '@/auth/authorize'
import { requireAdminCapabilityPage } from '@/auth/admin-capability-gate'
import { isWholeTenantActor } from '@/auth/scope'
import { listCourses, listSections } from './actions'
import { listTeachers } from './data'
import { listStudents } from '../students/actions'
import CourseForm from './course-form'
import SectionForm from './section-form'
import SectionRoster from './section-roster'
import CourseRestore from './course-restore'
import { Heading } from '@/components/ui/heading'
import { Panel } from '@/components/ui/panel'
import { Badge } from '@/components/ui/badge'

export default async function CoursesPage() {
  const ctx = await requireAuthContext()
  requirePagePermission(ctx, { course: ['list'] })
  await requireAdminCapabilityPage(ctx, 'courses')
  // CR2: only whole-tenant admins get the teacher picker; fetch the assignable list only for them.
  const canAssignTeacher = isWholeTenantActor(ctx)
  // 多教师改造: only owner/admin may CREATE courses/sections or EDIT their settings. A teacher/assistant
  // reaches this page (course:list) but sees it READ-ONLY — no create/edit forms, roster view-only.
  const canCreate = can(ctx.role, { course: ['create'] })
  const canUpdate = can(ctx.role, { course: ['update'] })
  const [courses, sections, students, teachers] = await Promise.all([
    listCourses(),
    listSections(),
    listStudents(),
    canAssignTeacher ? listTeachers(ctx) : Promise.resolve([]),
  ])
  const activeCourses = courses.filter((c) => !c.isArchived)
  const archivedCourses = courses.filter((c) => c.isArchived)
  const studentOptions = students
    .filter((s) => s.status !== 'archived')
    .map((s) => ({ id: s.id, name: s.name }))
  // 四张统计卡：全部来自本次渲染已经取到的数据，不新增查询。班级数只数在读课程下的班级——
  // 已归档课程的班级不计入「在读班级」，否则归档一门课会让这个数字反而看着没变。
  const activeSectionCount = sections.filter((s) =>
    activeCourses.some((c) => c.id === s.courseId),
  ).length

  // Figma redesign（/#super_admin/courses 的 AdminConsole「courses」视图）把在读/已归档合并进同一张
  // 课程网格，用卡片上的状态 Badge 区分，而不是两段纵向堆叠或 tab 切换。teacher/assistant 本来就看不
  // 到归档课程（canUpdate 门控），这里只是 admin 视角下的呈现方式变了，权限语义完全不变。
  const visibleCourses = canUpdate ? courses : activeCourses

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-brand mb-2 font-mono text-xs font-semibold tracking-widest">
            课程与班级
          </p>
          <Heading level={2}>课程&班级管理</Heading>
          <p className="text-ink-muted mt-1 max-w-2xl text-sm">
            维护课程模板、班级时段与容量，花名册与教师分配都在这里完成。
          </p>
        </div>
        <Badge tone="info">{canUpdate ? '管理员视图' : '只读视图'}</Badge>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: '在读课程', value: activeCourses.length },
          { label: '在读班级', value: activeSectionCount },
          { label: '已归档课程', value: archivedCourses.length },
          { label: '可报名学生', value: studentOptions.length },
        ].map((metric) => (
          <Panel key={metric.label} className="p-4">
            <p className="text-ink-muted text-xs">{metric.label}</p>
            <p className="text-brand mt-2 text-2xl font-bold tabular-nums">{metric.value}</p>
          </Panel>
        ))}
      </div>
      <Link
        href="/dashboard/teach"
        className="border-line bg-page text-ink-muted hover:bg-brand-50 flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm"
      >
        <span>课程与报告已统一到「教务工作台」——在班级内直接管理学生、排课、报告与导出。</span>
        <span className="text-ink shrink-0 font-medium">前往教务工作台 →</span>
      </Link>
      {canCreate && <CourseForm />}
      <div className="grid gap-4 lg:grid-cols-2">
        {visibleCourses.length === 0 && (
          <p className="text-ink-subtle text-sm">暂无课程，先创建一个课程模板。</p>
        )}
        {visibleCourses.map((c) => {
          const courseSections = sections.filter((s) => s.courseId === c.id)
          return (
            <Panel key={c.id} className="relative overflow-hidden p-4">
              <div className="bg-brand-gradient absolute inset-y-0 left-0 w-1" />
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <span className="bg-brand-50 text-brand flex size-9 shrink-0 items-center justify-center rounded-md">
                    <BookOpen size={18} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-brand text-xs font-semibold tracking-wide">
                      {[c.subject, c.level].filter(Boolean).join(' · ') || '—'}
                    </p>
                    <h3 className="text-ink text-sm font-semibold">{c.title}</h3>
                    <p className="text-ink-subtle text-xs">默认 {c.defaultDurationMinutes} 分钟</p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Badge tone={c.isArchived ? 'neutral' : 'success'}>
                    {c.isArchived ? '已归档' : '在读'}
                  </Badge>
                  {canUpdate &&
                    (c.isArchived ? <CourseRestore courseId={c.id} /> : <CourseForm course={c} />)}
                </div>
              </div>
              <ul className="border-line divide-line mb-3 flex flex-col divide-y border-y">
                {courseSections.map((s) => (
                  <li
                    key={s.id}
                    className="text-ink-muted flex flex-col gap-2 py-2 text-xs first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                        <span className="text-ink font-medium">{s.name ?? '（未命名班级）'}</span>
                        <Badge>{s.rrule ?? '无重复'}</Badge>
                        <Badge>{s.capacity} 人</Badge>
                      </div>
                      {/* 归档课程的班级仅展示信息，不提供编辑/花名册/导出——沿用改造前「已归档课程不可
                          操作班级」的权限语义，只是现在和在读课程共享同一张卡片，而不是完全不渲染班级列表。 */}
                      {!c.isArchived && (
                        <div className="flex shrink-0 items-center gap-2">
                          {canUpdate && (
                            <SectionForm
                              courseId={c.id}
                              defaultTeacherId={ctx.userId}
                              section={s}
                              teachers={teachers}
                              canAssignTeacher={canAssignTeacher}
                            />
                          )}
                          <SectionRoster
                            sectionId={s.id}
                            capacity={s.capacity}
                            students={studentOptions}
                            readOnly={!canUpdate}
                          />
                          <a
                            href={`/api/export/section/${s.id}`}
                            className="border-line-strong text-ink-muted hover:bg-brand-50 shrink-0 rounded-sm border px-2 py-1"
                          >
                            批量导出(ZIP)
                          </a>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
                {courseSections.length === 0 && (
                  <li className="text-ink-subtle py-2 text-xs">暂无班级</li>
                )}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-ink-subtle text-xs">{courseSections.length} 个班级</span>
                {!c.isArchived && canCreate && (
                  <SectionForm
                    courseId={c.id}
                    defaultTeacherId={ctx.userId}
                    teachers={teachers}
                    canAssignTeacher={canAssignTeacher}
                  />
                )}
              </div>
            </Panel>
          )
        })}
      </div>
    </section>
  )
}
