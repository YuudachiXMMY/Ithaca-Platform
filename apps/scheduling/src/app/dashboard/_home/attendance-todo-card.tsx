import Link from 'next/link'
import { DateTime } from 'luxon'
import { APP_TIME_ZONE } from '@/lib/timezone'
import type { AttendanceTodoItem } from '../home-data'

const ZONE = APP_TIME_ZONE

function fmt(d: Date) {
  return DateTime.fromJSDate(d, { zone: 'utc' }).setZone(ZONE)
}

export function AttendanceTodoCard({ items }: { items: AttendanceTodoItem[] }) {
  return (
    <section className="border-line bg-surface rounded-md border shadow-sm">
      <div className="border-line flex items-center justify-between gap-3 border-b px-5 py-4">
        <h2 className="text-ink text-sm font-bold">考勤待办</h2>
      </div>
      {items.length === 0 ? (
        <p className="text-ink-muted px-5 py-8 text-center text-sm">暂无漏录考勤的课次</p>
      ) : (
        <ul className="divide-line divide-y">
          {items.map((it) => {
            const s = fmt(it.startAt)
            return (
              <li key={it.lessonId}>
                <Link
                  href={`/dashboard/teach/${it.sectionId}?tab=lessons&lesson=${it.lessonId}`}
                  className="hover:bg-brand-50 flex items-center gap-3 px-5 py-4 text-sm tabular-nums"
                >
                  <div className="text-ink-muted w-24 shrink-0 text-xs">
                    {s.toFormat('MM月dd日 EEE', { locale: 'zh' })}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-ink truncate font-semibold">{it.title ?? '课节'}</p>
                    <p className="text-ink-muted truncate text-xs">{it.sectionLabel}</p>
                  </div>
                  <span className="bg-warning/10 text-warning shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold">
                    漏录 {it.missingCount}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
