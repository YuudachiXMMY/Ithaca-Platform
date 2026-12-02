import { requireAuthContext } from '@/auth/context'
import { requirePagePermission } from '@/auth/authorize'
import PushSubscribeButton from '@/components/push-subscribe-button'
import { listNotifications } from './data'
import NotificationPanel from './notification-panel'
import { Heading } from '@/components/ui/heading'

// Staff notification center. Two-layer auth — the page gates (below) and each action re-gates.
export default async function NotificationsPage() {
  const ctx = await requireAuthContext()
  requirePagePermission(ctx, { notification: ['list'] })
  const items = await listNotifications(ctx)

  return (
    <section className="flex max-w-3xl flex-col gap-6">
      <Heading level={2}>通知</Heading>
      <NotificationPanel items={items} />
      <PushSubscribeButton />
    </section>
  )
}
