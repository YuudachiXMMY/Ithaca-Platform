import { requireAuthContext } from '@/auth/context'
import { requirePagePermission, can } from '@/auth/authorize'
import { listRescheduleRequests } from './data'
import ReviewPanel from './review-panel'
import { Heading } from '@/components/ui/heading'

// Teacher/admin review queue. Pending requests only; approve moves the lesson via
// rescheduleLessonCore (same conflict check + GiST backstop as the calendar), reject closes it.
// Assistants can list but not approve/reject → the buttons are hidden (actions also re-check).
export default async function ReschedulePage() {
  const ctx = await requireAuthContext()
  requirePagePermission(ctx, { rescheduleRequest: ['list'] })
  const requests = await listRescheduleRequests(ctx, 'pending')
  const canReview = can(ctx.role, { rescheduleRequest: ['approve'] })

  return (
    <section className="flex max-w-3xl flex-col gap-6">
      <Heading level={2}>待处理改期申请</Heading>
      <ReviewPanel requests={requests} canReview={canReview} />
    </section>
  )
}
