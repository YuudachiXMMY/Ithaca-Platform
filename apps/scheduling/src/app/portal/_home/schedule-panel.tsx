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
    <section className="border-line bg-surface rounded-md border shadow-sm">
      <div className="border-line flex items-center justify-between gap-3 border-b px-5 py-4">
        <h2 className="text-ink text-sm font-bold">本周课表</h2>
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
      <div className="border-line border-t px-5">
        {lessons.length === 0 ? (
          <p className="text-ink-muted py-6 text-center text-sm">这一天没有排课</p>
        ) : (
          <ul>
            {lessons.map((lesson) => (
              <li
                key={lesson.id}
                className="border-line flex items-center gap-3 border-b py-4 last:border-0"
              >
                <div className="text-ink-muted w-14 shrink-0 text-xs">
                  {formatLessonTimeRange(lesson)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-ink truncate text-sm font-semibold">
                    {lesson.title ?? '课节'}
                  </p>
                  <p className="text-ink-muted truncate text-xs">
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
