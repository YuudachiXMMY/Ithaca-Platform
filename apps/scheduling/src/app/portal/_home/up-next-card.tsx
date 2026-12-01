import { formatLessonTimeRange } from '../home-view'
import type { LessonWithStudent } from '../home-view'

export function UpNextCard({ lesson }: { lesson: LessonWithStudent | null }) {
  if (!lesson) {
    return (
      <div className="border-line bg-brand-50 flex min-h-[220px] flex-col items-center justify-center rounded-lg border p-7 text-center">
        <p className="font-display text-ink text-xl font-semibold">近期没有排课</p>
        <p className="text-ink-muted mt-2 text-sm">有新的排课安排后会在这里显示。</p>
      </div>
    )
  }

  return (
    <div className="border-brand-100 bg-brand-soft relative flex min-h-[220px] flex-col justify-center rounded-lg border p-7">
      <p className="text-brand flex items-center gap-1.5 text-xs font-semibold tracking-wide">
        <span aria-hidden className="bg-brand h-1.5 w-1.5 rounded-full" />
        下一节课
      </p>
      <h2 className="font-display text-brand-secondary mt-3 text-2xl font-bold">
        {lesson.title ?? '课节'}
      </h2>
      <p className="text-ink-muted mt-2 text-sm">
        {lesson.studentName} · {formatLessonTimeRange(lesson)}
        {lesson.location ? ` · ${lesson.location}` : ''}
      </p>
    </div>
  )
}
