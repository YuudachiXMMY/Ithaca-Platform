import Link from 'next/link'
import { cn } from '@/lib/cn'
import { formatLessonTimeRange } from '../home-view'
import type { WeekDay, LessonWithStudent } from '../home-view'

function dayHref(date: string, child: string | null): string {
  const params = new URLSearchParams({ day: date })
  if (child) params.set('child', child)
  return `/portal?${params.toString()}`
}

export function SchedulePanel({
  days,
  selectedDay,
  lessons,
  selectedChild,
}: {
  days: WeekDay[]
  selectedDay: string
  lessons: LessonWithStudent[]
  selectedChild: string | null
}) {
  return (
    <section className="rounded-md border border-line bg-surface shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 className="text-sm font-bold text-ink">本周课表</h2>
      </div>
      <div className="flex gap-1.5 px-5 py-4">
        {days.map((day) => (
          <Link
            key={day.date}
            href={dayHref(day.date, selectedChild)}
            aria-current={day.date === selectedDay ? 'page' : undefined}
            className={cn(
              'flex flex-1 flex-col items-center gap-1 rounded-sm border px-1 py-2 text-xs transition',
              day.date === selectedDay
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-brand-50 text-ink-muted hover:border-brand-200',
            )}
          >
            <span>{day.weekdayLabel}</span>
            <strong className="font-display text-base">{day.dayOfMonth}</strong>
            <span
              aria-hidden
              className={cn(
                'h-1 w-1 rounded-full',
                day.hasLesson
                  ? day.date === selectedDay
                    ? 'bg-white'
                    : 'bg-brand-300'
                  : 'bg-transparent',
              )}
            />
          </Link>
        ))}
      </div>
      <div className="border-t border-line px-5">
        {lessons.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-muted">这一天没有排课</p>
        ) : (
          <ul>
            {lessons.map((lesson) => (
              <li
                key={lesson.id}
                className="flex items-center gap-3 border-b border-line py-4 last:border-0"
              >
                <div className="w-14 shrink-0 text-xs text-ink-muted">
                  {formatLessonTimeRange(lesson)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{lesson.title ?? '课节'}</p>
                  <p className="truncate text-xs text-ink-muted">
                    {lesson.studentName}
                    {lesson.location ? ` · ${lesson.location}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
