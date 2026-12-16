'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { ClassSection } from './actions'
import type { SectionTeacherRow } from './section-teacher-actions'
import type { TeacherOption } from './data'
import SectionForm from './section-form'
import SectionRoster from './section-roster'
import SectionTeachersPanel from './section-teachers-panel'
import SectionDangerZone from '../teach/[sectionId]/section-danger-zone'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

interface StudentOption {
  id: string
  name: string
}

// Figma redesign（AdminConsole 的 ClassManager）把「编辑 / 管理学生 / 批量导出(ZIP)」从课程卡片上
// 常驻的三个按钮，收进点击「管理班级」才弹出的窗口；按用户要求又加了「教务工作台」设置 tab 里原本
// 只有教务工作台才有的「教师/助教分配」与「危险操作」（取消未来课节 / 按班级单独归档）。两层弹窗
// （课程级的班级列表 / 单个班级的管理详情）按用户确认是两个独立的 <dialog>，不是同一个弹窗换内容
// ——用一个 view 状态机切换，但从不同时挂载两个 role="dialog" 节点。
type View = 'closed' | 'list' | { section: ClassSection }

export default function CourseClassesDialog({
  courseId,
  courseTitle,
  sections,
  sectionTeachers,
  defaultTeacherId,
  teachers,
  canAssignTeacher,
  assignableTeachers,
  students,
  canCreate,
  canUpdate,
}: {
  courseId: string
  courseTitle: string
  sections: ClassSection[]
  sectionTeachers: Record<string, SectionTeacherRow[]>
  defaultTeacherId: string
  teachers: TeacherOption[]
  canAssignTeacher: boolean
  assignableTeachers: TeacherOption[]
  students: StudentOption[]
  canCreate: boolean
  canUpdate: boolean
}) {
  const [view, setView] = useState<View>('closed')
  const open = view !== 'closed'
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(() => setView('closed'))
  const titleId = useId()

  useEffect(() => {
    closeRef.current = () => setView('closed')
  })

  // B24 同款焦点管理（见 schedule/lesson-detail.tsx）：打开时把焦点移入 + Tab 焦点陷阱 + Escape
  // 关闭 + 关闭时归还焦点。list/detail 两个视图共享同一个 panelRef，从不同时挂载，这个 effect 只在
  // open 的 false→true/true→false 跳变时跑一次；keydown handler 内部每次现查 focusable 子节点，
  // 所以 list→detail 切换期间（open 全程为 true，effect 不重跑）依然按当前视图的内容正确生效。
  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    panelRef.current?.focus()

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        closeRef.current()
        return
      }
      if (e.key !== 'Tab' || !panelRef.current) return
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === panelRef.current)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus()
    }
  }, [open])

  // list → detail（或反向）切换时手动把焦点挪回面板：上面那个 effect 只在 open 本身跳变时跑，
  // 视图内部切换不会重新触发它。
  useEffect(() => {
    if (open) panelRef.current?.focus()
  }, [open, view])

  return (
    <>
      <Button variant="secondary" onClick={() => setView('list')}>
        管理班级
      </Button>

      {view === 'list' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
          onClick={() => setView('closed')}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="bg-surface flex max-h-[85vh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-md p-6 shadow-xl outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id={titleId} className="text-ink text-base font-semibold">
                管理「{courseTitle}」的班级
              </h3>
              <button
                type="button"
                className="text-ink-subtle hover:text-ink text-sm"
                onClick={() => setView('closed')}
              >
                关闭
              </button>
            </div>

            <ul className="border-line divide-line divide-y rounded-md border">
              {sections.length === 0 && (
                <li className="text-ink-subtle px-3 py-2 text-xs">暂无班级</li>
              )}
              {sections.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                >
                  <button
                    type="button"
                    className="text-brand text-left font-medium underline underline-offset-4"
                    onClick={() => setView({ section: s })}
                  >
                    {s.name ?? '（未命名班级）'}
                  </button>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Badge>{s.rrule ?? '无重复'}</Badge>
                    <Badge>{s.capacity} 人</Badge>
                  </span>
                </li>
              ))}
            </ul>

            {canCreate && (
              <SectionForm
                courseId={courseId}
                defaultTeacherId={defaultTeacherId}
                teachers={teachers}
                canAssignTeacher={canAssignTeacher}
              />
            )}
          </div>
        </div>
      )}

      {typeof view === 'object' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
          onClick={() => setView('closed')}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="bg-surface flex max-h-[85vh] w-full max-w-lg flex-col gap-6 overflow-y-auto rounded-md p-6 shadow-xl outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id={titleId} className="text-ink text-base font-semibold">
                {view.section.name ?? '（未命名班级）'}
              </h3>
              <button
                type="button"
                className="text-ink-subtle hover:text-ink text-sm"
                onClick={() => setView('closed')}
              >
                关闭
              </button>
            </div>

            {canUpdate && (
              <div className="flex flex-col gap-2">
                <h4 className="text-ink text-sm font-medium">班级设置</h4>
                <SectionForm
                  courseId={courseId}
                  defaultTeacherId={defaultTeacherId}
                  section={view.section}
                  teachers={teachers}
                  canAssignTeacher={canAssignTeacher}
                  embedded
                />
              </div>
            )}

            <div className="flex flex-col gap-2">
              <h4 className="text-ink text-sm font-medium">学生</h4>
              <SectionRoster
                sectionId={view.section.id}
                capacity={view.section.capacity}
                students={students}
                readOnly={!canUpdate}
                embedded
              />
            </div>

            <div className="flex flex-col gap-2">
              <h4 className="text-ink text-sm font-medium">教师 / 助教</h4>
              <SectionTeachersPanel
                sectionId={view.section.id}
                teachers={sectionTeachers[view.section.id] ?? []}
                candidates={canUpdate ? assignableTeachers : []}
                canManage={canUpdate}
              />
            </div>

            <a
              href={`/api/export/section/${view.section.id}`}
              className="border-line-strong text-ink-muted hover:bg-brand-50 self-start rounded-sm border px-3 py-1.5 text-sm"
            >
              批量导出(ZIP)
            </a>

            {canUpdate && (
              <SectionDangerZone sectionId={view.section.id} onArchived={() => setView('closed')} />
            )}
          </div>
        </div>
      )}
    </>
  )
}
