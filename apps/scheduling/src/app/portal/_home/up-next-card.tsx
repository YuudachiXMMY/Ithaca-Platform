import { formatLessonTimeRange } from '../home-view'
import type { LessonWithStudent } from '../home-view'

export function UpNextCard({ lesson }: { lesson: LessonWithStudent | null }) {
  if (!lesson) {
    return (
      <div className="flex min-h-[220px] flex-col items-center justify-center rounded-lg border border-line bg-brand-50 p-7 text-center">
        <p className="font-display text-xl font-semibold text-ink">近期没有排课</p>
        <p className="mt-2 text-sm text-ink-muted">有新的排课安排后会在这里显示。</p>
      </div>
    )
  }

  return (
    <div className="relative flex min-h-[220px] flex-col justify-center rounded-lg border border-brand-100 bg-brand-soft p-7">
      <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-brand">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand" />
        下一节课
      </p>
      <h2 className="mt-3 font-display text-2xl font-bold text-brand-secondary">
        {lesson.title ?? '课节'}
      </h2>
      <p className="mt-2 text-sm text-ink-muted">
        {lesson.studentName} · {formatLessonTimeRange(lesson)}
        {lesson.location ? ` · ${lesson.location}` : ''}
      </p>
    </div>
  )
}
