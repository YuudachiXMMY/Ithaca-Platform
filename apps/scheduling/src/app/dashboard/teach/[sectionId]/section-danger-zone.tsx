'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { cancelSeriesAction } from '@/app/dashboard/schedule/actions'
import { archiveSection } from '@/app/dashboard/courses/actions'
import InlineConfirm from '@/app/dashboard/_components/inline-confirm'
import { useFlash } from '@/app/dashboard/_components/use-flash'

export default function SectionDangerZone({
  sectionId,
  onArchived,
}: {
  sectionId: string
  // 归档成功后默认跳回教务工作台根路径（原始调用方 [sectionId] 工作台：班级从侧栏消失，总要导航去
  // 某处）。课程页「管理班级」弹窗复用本组件时传入替代回调，避免把用户整页带离 /dashboard/courses。
  onArchived?: () => void
}) {
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  const { flash, show } = useFlash()
  const [err, setErr] = useState<string | null>(null)

  return (
    <div className="border-critical/30 flex flex-col gap-2 rounded-lg border p-4">
      <h3 className="text-critical text-sm font-medium">危险操作</h3>
      <p className="text-ink-muted text-xs">取消本班级全部未来课节；已上的课节与出勤记录会保留。</p>
      <div className="flex items-center gap-2">
        <InlineConfirm
          danger
          label="取消全部未来课节"
          confirmLabel="确认取消"
          disabled={pending}
          onConfirm={() =>
            startTransition(async () => {
              // F7: cancelSeriesAction is throw-style (requirePermission / ownership / expired session all
              // throw, not { ok, error }). Without this catch an unhandled rejection bubbles to error.tsx and
              // replaces the whole Settings tab — discarding unsaved CourseForm/SectionForm edits on the same
              // panel. Surface the message inline (red) instead, matching the sibling Export/Share/Report panels.
              setErr(null)
              try {
                const res = await cancelSeriesAction(sectionId)
                show(`已取消 ${res.canceled} 节课`)
                router.refresh()
              } catch (e) {
                setErr(e instanceof Error ? e.message : '取消失败')
              }
            })
          }
        />
        {flash && (
          <span aria-live="polite" className="text-success text-xs">
            {flash}
          </span>
        )}
        {err && (
          <span aria-live="polite" className="text-critical text-xs">
            {err}
          </span>
        )}
      </div>

      <div className="border-critical/20 mt-2 border-t pt-2">
        <p className="text-ink-muted mb-2 text-xs">
          归档本班级：从课程与班级列表中隐藏；课节、出勤与报告都会保留，可随时在侧栏「已归档班级」中恢复。
        </p>
        <div className="flex items-center gap-2">
          <InlineConfirm
            danger
            label="归档班级"
            confirmLabel="确认归档"
            disabled={pending}
            onConfirm={() =>
              startTransition(async () => {
                // archiveSection returns {ok,error} (production redacts thrown Server Action errors). On
                // success the section leaves the rail (listSections filters archived); the [sectionId]
                // route itself still renders (getSectionHeader uses findById, which keeps archived rows),
                // but navigate to the workspace root anyway so the user lands somewhere still in the rail.
                // requireAuthContext() runs BEFORE archiveSection's own try/catch, so an expired-session
                // throw is caught here (matching the cancelSeries handler above) rather than bubbling to
                // error.tsx and discarding unsaved edits on the same panel.
                setErr(null)
                try {
                  const res = await archiveSection(sectionId)
                  if (!res.ok) {
                    setErr(res.error)
                    return
                  }
                  if (onArchived) {
                    onArchived()
                  } else {
                    router.push('/dashboard/teach')
                  }
                  router.refresh()
                } catch (e) {
                  setErr(e instanceof Error ? e.message : '归档失败')
                }
              })
            }
          />
        </div>
      </div>
    </div>
  )
}
