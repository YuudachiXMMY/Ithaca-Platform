import Link from 'next/link'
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
import { CourseStatusTabs } from './course-status-tabs'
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

  const activeList = (
    <div className="flex flex-col gap-4">
      {activeCourses.length === 0 && (
        <p className="text-ink-subtle text-sm">暂无课程，先创建一个课程模板。</p>
      )}
      {activeCourses.map((c) => {
        const courseSections = sections.filter((s) => s.courseId === c.id)
        return (
          <Panel key={c.id} className="p-4">
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-ink text-sm font-semibold">{c.title}</h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge>{c.subject ?? '—'}</Badge>
                  <Badge>{c.level ?? '—'}</Badge>
                  <Badge>默认 {c.defaultDurationMinutes} 分钟</Badge>
                </div>
              </div>
              {canUpdate && <CourseForm course={c} />}
            </div>
            <ul className="mb-3 flex flex-col gap-2">
              {courseSections.map((s) => (
                <li
                  key={s.id}
                  className="border-line text-ink-muted flex flex-col gap-2 rounded-sm border p-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      <span className="text-ink font-medium">{s.name ?? '（未命名班级）'}</span>
                      <Badge>{s.rrule ?? '无重复'}</Badge>
                      <Badge>{s.capacity} 人</Badge>
                    </div>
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
                  </div>
                </li>
              ))}
              {courseSections.length === 0 && <li className="text-ink-subtle text-xs">暂无班级</li>}
            </ul>
            {canCreate && (
              <SectionForm
                courseId={c.id}
                defaultTeacherId={ctx.userId}
                teachers={teachers}
                canAssignTeacher={canAssignTeacher}
              />
            )}
          </Panel>
        )
      })}
    </div>
  )

  // 多教师改造: the archived block is a management-only area — its sole control is CourseRestore, which
  // requires course:update. Only rendered for canUpdate actors via the tabs below, so a section-scoped
  // teacher/assistant never sees a dead restore button that always fails server-side authorization.
  const archivedList = (
    <div className="flex flex-col gap-2">
      {archivedCourses.length === 0 ? (
        <p className="text-ink-subtle text-sm">暂无已归档课程。</p>
      ) : (
        <ul className="border-line divide-line divide-y rounded-md border">
          {archivedCourses.map((c) => (
            <li
              key={c.id}
              className="text-ink-muted flex items-center justify-between px-4 py-3 text-sm"
            >
              <span className="flex flex-wrap items-center gap-2">
                {c.title}
                <Badge>{c.subject ?? '—'}</Badge>
                <Badge>{c.level ?? '—'}</Badge>
              </span>
              <CourseRestore courseId={c.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-brand mb-2 text-xs font-semibold">课程与班级管理</p>
          <Heading level={2}>课程</Heading>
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
      {canUpdate ? (
        <CourseStatusTabs
          activeContent={activeList}
          archivedContent={archivedList}
          archivedCount={archivedCourses.length}
        />
      ) : (
        activeList
      )}
    </section>
  )
}
