import Link from 'next/link'
import { DateTime } from 'luxon'
import { APP_TIME_ZONE } from '@/lib/timezone'
import type { UpcomingLesson } from '../home-data'

const ZONE = APP_TIME_ZONE

function fmt(d: Date) {
  return DateTime.fromJSDate(d, { zone: 'utc' }).setZone(ZONE)
}

export function UpcomingLessonsCard({ lessons }: { lessons: UpcomingLesson[] }) {
  return (
    <section className="border-line bg-surface rounded-md border shadow-sm">
      <div className="border-line flex items-center justify-between gap-3 border-b px-5 py-4">
        <h2 className="text-ink text-sm font-bold">未来 7 天课表</h2>
      </div>
      {lessons.length === 0 ? (
        <p className="text-ink-muted px-5 py-8 text-center text-sm">未来 7 天暂无排课</p>
      ) : (
        <ul className="divide-line divide-y">
          {lessons.map((l) => {
            const s = fmt(l.startAt)
            const e = fmt(l.endAt)
            return (
              <li key={l.id}>
                <Link
                  href={`/dashboard/teach/${l.sectionId}?tab=lessons&lesson=${l.id}`}
                  className="hover:bg-brand-50 flex items-center gap-3 px-5 py-4 text-sm tabular-nums"
                >
                  <div className="text-ink-muted w-28 shrink-0 text-xs">
                    {s.toFormat('MM月dd日 EEE', { locale: 'zh' })}
                    <br />
                    {s.toFormat('HH:mm')}–{e.toFormat('HH:mm')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-ink truncate font-semibold">{l.title ?? '课节'}</p>
                    <p className="text-ink-muted truncate text-xs">
                      {l.sectionLabel}
                      {l.location ? ` · ${l.location}` : ''}
                    </p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
