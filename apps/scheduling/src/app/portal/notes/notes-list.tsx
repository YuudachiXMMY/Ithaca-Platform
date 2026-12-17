'use client'

import { useMemo, useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import { filterNotes, sectionOptions, sessionOptions, noteTitle, noteExcerpt } from './filter'
import type { PortalLessonNote } from './data'
import NoteDialog from './note-dialog'
import { Select, Input } from '@/components/ui/field'
import { Heading } from '@/components/ui/heading'
import { cn } from '@/lib/cn'

// 门户课节笔记列表（Figma「Class notes」卡片网格重设计）：两列卡片网格 + 按课程班级的 tab 筛选
// （对齐 Figma 的 .tabs，带数量徽标）+ 搜索框 + 按单节课(session)的二级下拉细化。数据已在服务端做
// 行级 scope + 仅 shared + 同意门复检；本组件只负责视图收敛。点卡片展开 NoteDialog 看全文
// （MarkdownView 渲染 Markdown + LaTeX，与之前行为一致，只是从「铺在列表里」挪进了弹窗）。
export default function NotesList({ notes }: { notes: PortalLessonNote[] }) {
  const [sectionId, setSectionId] = useState('')
  const [lessonId, setLessonId] = useState('')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  const sections = useMemo(() => sectionOptions(notes), [notes])
  const sessions = useMemo(() => sessionOptions(notes, sectionId), [notes, sectionId])
  const filtered = useMemo(
    () => filterNotes(notes, { sectionId, lessonId, query }),
    [notes, sectionId, lessonId, query],
  )
  const openNote = openId ? notes.find((n) => n.id === openId) : undefined

  // 切换班级时，若已选的单节课不在新班级下，清空 session 选择，避免出现空结果的悬挂筛选。
  const onSection = (id: string) => {
    setSectionId(id)
    if (lessonId && !notes.some((n) => n.lessonId === lessonId && (!id || n.sectionId === id))) {
      setLessonId('')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="border-line flex flex-wrap items-center justify-between gap-4 border-b pb-1">
        <div className="flex flex-wrap gap-5" role="group" aria-label="按课程班级筛选">
          <button
            type="button"
            aria-pressed={sectionId === ''}
            className={cn(
              'text-ink-muted relative pb-3 text-xs',
              sectionId === ''
                ? 'border-brand text-ink border-b-2 font-semibold'
                : 'hover:text-ink',
            )}
            onClick={() => onSection('')}
          >
            全部课程
            <span className="bg-brand-50 text-ink-muted ml-1.5 rounded px-1.5 py-0.5 text-xs">
              {notes.length}
            </span>
          </button>
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={sectionId === s.id}
              className={cn(
                'text-ink-muted relative pb-3 text-xs whitespace-nowrap',
                sectionId === s.id
                  ? 'border-brand text-ink border-b-2 font-semibold'
                  : 'hover:text-ink',
              )}
              onClick={() => onSection(s.id)}
            >
              {s.label}
              <span className="bg-brand-50 text-ink-muted ml-1.5 rounded px-1.5 py-0.5 text-xs">
                {s.count}
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Search size={16} className="text-ink-subtle shrink-0" aria-hidden="true" />
          <Input
            placeholder="搜索课节笔记..."
            aria-label="搜索课节笔记"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full sm:w-48"
          />
        </div>
      </div>

      <Select
        aria-label="按单节课筛选"
        value={lessonId}
        onChange={(e) => setLessonId(e.target.value)}
        className="sm:w-auto"
      >
        <option value="">全部课节</option>
        {sessions.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label} ({s.count})
          </option>
        ))}
      </Select>

      {filtered.length === 0 ? (
        <p className="text-ink-subtle text-sm">暂无符合筛选条件的课节笔记</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filtered.map((n) => (
            <button
              key={n.id}
              type="button"
              className="border-line bg-surface hover:border-line-strong flex flex-col gap-3 rounded-md border p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              onClick={() => setOpenId(n.id)}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-ink-subtle text-xs font-semibold tracking-wide uppercase">
                  {n.sectionLabel}
                </span>
                <span className="text-ink-subtle text-xs tabular-nums">{n.lessonDate}</span>
              </div>
              <Heading level={3}>{noteTitle(n)}</Heading>
              <p className="text-ink-muted min-h-10 text-sm leading-relaxed">{noteExcerpt(n)}</p>
              <div className="border-line text-ink-muted flex items-center justify-between border-t pt-3 text-xs">
                <span>查看详情</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </div>
            </button>
          ))}
        </div>
      )}

      {openNote && <NoteDialog note={openNote} onClose={() => setOpenId(null)} />}
    </div>
  )
}
