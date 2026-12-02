'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { DateTime } from 'luxon'
import { markNotificationRead, markAllNotificationsRead } from './actions'
import type { NotificationRow } from './data'
import { APP_TIME_ZONE } from '@/lib/timezone'
import { Button } from '@/components/ui/button'
import { Anchor } from '@/components/ui/anchor'

const ZONE = APP_TIME_ZONE

function fmt(iso: string | null): string {
  if (!iso) return ''
  return DateTime.fromISO(iso, { zone: 'utc' }).setZone(ZONE).toFormat('MM月dd日 HH:mm')
}

export default function NotificationPanel({ items }: { items: NotificationRow[] }) {
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  const hasUnread = items.some((i) => i.readAt === null)

  function markRead(id: string) {
    startTransition(async () => {
      const res = await markNotificationRead(id)
      if (res.ok) router.refresh()
    })
  }
  function markAll() {
    startTransition(async () => {
      const res = await markAllNotificationsRead()
      if (res.ok) router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-3">
      {hasUnread && (
        <div className="flex justify-end">
          <Button variant="text" onClick={markAll} disabled={pending}>
            全部标为已读
          </Button>
        </div>
      )}
      {items.length === 0 ? (
        <p className="text-ink-subtle text-sm">暂无通知。</p>
      ) : (
        <ul
          className="divide-line border-line divide-y rounded-lg border"
          data-testid="notification-list"
        >
          {items.map((n) => {
            const unread = n.readAt === null
            const content = (
              <div className="flex flex-1 flex-col gap-1">
                <div className="flex items-center gap-2">
                  {unread && (
                    <span aria-hidden className="bg-brand h-2 w-2 shrink-0 rounded-full" />
                  )}
                  <span className={unread ? 'text-ink font-medium' : 'text-ink-muted'}>
                    {n.title}
                  </span>
                </div>
                {n.body && <span className="text-ink-subtle text-xs">{n.body}</span>}
                <span className="text-ink-subtle text-xs">{fmt(n.createdAt)}</span>
              </div>
            )
            return (
              <li
                key={n.id}
                data-testid="notification-item"
                data-notification-id={n.id}
                className="flex items-start justify-between gap-3 px-4 py-3 text-sm"
              >
                {n.url ? (
                  <Anchor href={n.url} className="flex-1 hover:underline">
                    {content}
                  </Anchor>
                ) : (
                  content
                )}
                {unread && (
                  <Button
                    variant="text"
                    className="shrink-0"
                    onClick={() => markRead(n.id)}
                    disabled={pending}
                  >
                    标为已读
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
