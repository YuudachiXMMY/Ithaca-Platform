'use client'

import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import CourseForm from '../courses/course-form'
import SectionForm from '../courses/section-form'
import CourseRestore from '../courses/course-restore'
import SectionRestore from '../courses/section-restore'
import type { Course, ClassSection } from '../courses/actions'

// Left rail: Course → Section navigation. Modelled as <nav> + nested lists with aria-current (NOT
// role="tree") — it IS link navigation, so this gives correct SR semantics and lets the create/restore
// controls sit as ordinary focusable siblings without breaking a tree's single-tabstop model. On
// mobile the parent layout stacks this above the main pane, so every control stays reachable.
export default function CourseTree({
  courses,
  sections,
  archivedSections = [],
  perms,
  defaultTeacherId,
}: {
  courses: Course[]
  sections: ClassSection[]
  archivedSections?: ClassSection[]
  perms: { canCreate: boolean; canManage: boolean }
  defaultTeacherId: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const activeId = pathname.split('/')[3] // /dashboard/teach/<sectionId>

  const activeCourses = courses.filter((c) => !c.isArchived)
  const archivedCourses = courses.filter((c) => c.isArchived)
  const sectionsByCourse = new Map<string, ClassSection[]>()
  for (const s of sections) {
    const arr = sectionsByCourse.get(s.courseId) ?? []
    arr.push(s)
    sectionsByCourse.set(s.courseId, arr)
  }
  // Archived sections whose parent course is still active — surfaced in a restore list at the bottom of
  // the rail. A section whose parent course is ALSO archived is intentionally omitted here: restore the
  // course first (it reappears in the active tree), then its archived sections show up in this list.
  const activeCourseIds = new Set(activeCourses.map((c) => c.id))
  const courseTitle = new Map(courses.map((c) => [c.id, c.title]))
  const restorableSections = archivedSections.filter((s) => activeCourseIds.has(s.courseId))

  return (
    <nav aria-label="课程与班级" className="flex flex-col gap-3 md:sticky md:top-4">
      {perms.canCreate && (
        <details className="border-line rounded-lg border shadow-sm">
          <summary className="text-ink hover:bg-brand-50 cursor-pointer px-3 py-2 text-xs font-medium">
            ＋ 新建课程
          </summary>
          <div className="border-line border-t p-3">
            <CourseForm alwaysOpen />
          </div>
        </details>
      )}

      {activeCourses.length === 0 && <p className="text-ink-subtle px-1 text-xs">暂无课程</p>}

      <ul className="flex flex-col gap-3">
        {activeCourses.map((c) => {
          const courseSections = sectionsByCourse.get(c.id) ?? []
          return (
            <li key={c.id} className="flex flex-col gap-1">
              <div className="text-ink-muted px-1 text-xs font-semibold tracking-wide">
                {c.title}
              </div>
              <ul className="flex flex-col gap-0.5">
                {courseSections.map((s) => {
                  const active = s.id === activeId
                  return (
                    <li key={s.id}>
                      <Link
                        href={`/dashboard/teach/${s.id}?tab=lessons`}
                        aria-current={active ? 'page' : undefined}
                        className={`block rounded px-2 py-1 text-sm tabular-nums ${
                          active ? 'bg-brand text-white' : 'text-ink hover:bg-brand-50'
                        }`}
                      >
                        {s.name ?? '（未命名班级）'}
                      </Link>
                    </li>
                  )
                })}
                {courseSections.length === 0 && (
                  <li className="text-ink-subtle px-2 text-xs">暂无班级</li>
                )}
              </ul>
              {perms.canCreate && (
                <div className="px-1">
                  <SectionForm
                    courseId={c.id}
                    defaultTeacherId={defaultTeacherId}
                    onCreated={(id) => router.push(`/dashboard/teach/${id}?tab=lessons`)}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {perms.canManage && restorableSections.length > 0 && (
        <details className="border-line rounded-lg border">
          <summary className="text-ink-muted hover:bg-brand-50 cursor-pointer px-3 py-2 text-xs">
            已归档班级（{restorableSections.length}）
          </summary>
          <ul className="divide-line border-line divide-y border-t">
            {restorableSections.map((s) => (
              <li
                key={s.id}
                className="text-ink-muted flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <span className="truncate">
                  {courseTitle.get(s.courseId) ?? '课程'} · {s.name ?? '（未命名班级）'}
                </span>
                <SectionRestore sectionId={s.id} />
              </li>
            ))}
          </ul>
        </details>
      )}

      {perms.canManage && archivedCourses.length > 0 && (
        <details className="border-line rounded-lg border">
          <summary className="text-ink-muted hover:bg-brand-50 cursor-pointer px-3 py-2 text-xs">
            已归档课程（{archivedCourses.length}）
          </summary>
          <ul className="divide-line border-line divide-y border-t">
            {archivedCourses.map((c) => (
              <li
                key={c.id}
                className="text-ink-muted flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <span className="truncate">{c.title}</span>
                <CourseRestore courseId={c.id} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </nav>
  )
}
