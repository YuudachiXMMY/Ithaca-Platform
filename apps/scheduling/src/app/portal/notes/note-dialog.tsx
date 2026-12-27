'use client'

import { useEffect, useId, useRef } from 'react'
import { CalendarDays } from 'lucide-react'
import MarkdownView from '@/lib/markdown-view'
import { noteTitle, noteBodyWithoutHeading } from './filter'
import type { PortalLessonNote } from './data'
import { Heading } from '@/components/ui/heading'

// 课节笔记详情弹窗（Figma「Class notes」卡片网格重设计：点卡片展开全文）。焦点管理照抄
// dashboard/courses/course-classes-dialog.tsx 已有的无障碍模式（焦点陷阱 + Escape + 点击遮罩关闭 +
// 关闭时归还焦点），保持与本仓库其它弹窗一致。正文仍用 MarkdownView 渲染 —— 真实数据是 Markdown+LaTeX，
// 这是功能的既有承诺，这次改造不退化。
export default function NoteDialog({
  note,
  onClose,
}: {
  note: PortalLessonNote
  onClose: () => void
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  const titleId = useId()

  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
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
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="bg-surface flex max-h-[85vh] w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded-md p-6 shadow-xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-ink-subtle flex items-center gap-1.5 text-xs">
              <CalendarDays size={14} aria-hidden="true" />
              {note.sectionLabel} · {note.lessonDate}
            </span>
            <Heading id={titleId} level={1}>
              {noteTitle(note)}
            </Heading>
          </div>
          <button
            type="button"
            className="text-ink-subtle hover:text-ink shrink-0 text-sm"
            onClick={onClose}
          >
            关闭
          </button>
        </div>
        <MarkdownView>{noteBodyWithoutHeading(note)}</MarkdownView>
      </div>
    </div>
  )
}
