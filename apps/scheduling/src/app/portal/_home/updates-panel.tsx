import { formatDateTime } from '@/lib/format-datetime'
import type { NotificationRow } from '../notifications/data'

export function UpdatesPanel({ notifications }: { notifications: NotificationRow[] }) {
  return (
    <section className="border-line bg-surface rounded-md border shadow-sm">
      <div className="border-line flex items-center justify-between gap-3 border-b px-5 py-4">
        <h2 className="text-ink text-sm font-bold">最新动态</h2>
      </div>
      {notifications.length === 0 ? (
        <p className="text-ink-muted px-5 py-8 text-center text-sm">暂无动态</p>
      ) : (
        <ul>
          {notifications.map((n) => (
            <li
              key={n.id}
              className="border-line flex items-start gap-2 border-b px-5 py-4 last:border-0"
            >
              {!n.readAt && (
                <span aria-hidden className="bg-brand mt-1.5 h-1 w-1 shrink-0 rounded-full" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-ink truncate text-sm font-semibold">{n.title}</p>
                {n.body && <p className="text-ink-muted mt-1 truncate text-xs">{n.body}</p>}
                <p className="text-ink-muted mt-1.5 text-xs">{formatDateTime(n.createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
