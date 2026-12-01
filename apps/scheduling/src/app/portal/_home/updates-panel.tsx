import { formatDateTime } from '@/lib/format-datetime'
import type { NotificationRow } from '../notifications/data'

export function UpdatesPanel({ notifications }: { notifications: NotificationRow[] }) {
  return (
    <section className="rounded-md border border-line bg-surface shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 className="text-sm font-bold text-ink">最新动态</h2>
      </div>
      {notifications.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">暂无动态</p>
      ) : (
        <ul>
          {notifications.map((n) => (
            <li
              key={n.id}
              className="flex items-start gap-2 border-b border-line px-5 py-4 last:border-0"
            >
              {!n.readAt && (
                <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{n.title}</p>
                {n.body && <p className="mt-1 truncate text-xs text-ink-muted">{n.body}</p>}
                <p className="mt-1.5 text-xs text-ink-muted">{formatDateTime(n.createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
