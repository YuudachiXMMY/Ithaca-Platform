import { requireAuthContext } from '@/auth/context'
import { requirePagePermission, can } from '@/auth/authorize'
import { canAdminCapability } from '@/auth/admin-capability-gate'
import { listRescheduleRequests } from './data'
import ReviewPanel from './review-panel'
import { Heading } from '@/components/ui/heading'

// Teacher/admin review queue. Pending requests only; approve moves the lesson via
// rescheduleLessonCore (same conflict check + GiST backstop as the calendar), reject closes it.
// Assistants can list but not approve/reject → the buttons are hidden (actions also re-check).
//
// orch-review PR#41 C2: canReview also folds in the M3 'schedule' admin_capability (no-ops for
// non-admin roles) so an admin whose capability was revoked sees the buttons hidden here instead
// of hitting the server-side AuthError in approveRescheduleRequest/rejectRescheduleRequest.
export default async function ReschedulePage() {
  const ctx = await requireAuthContext()
  requirePagePermission(ctx, { rescheduleRequest: ['list'] })
  const [requests, hasScheduleCapability] = await Promise.all([
    listRescheduleRequests(ctx, 'pending'),
    canAdminCapability(ctx, 'schedule'),
  ])
  const canReview = can(ctx.role, { rescheduleRequest: ['approve'] }) && hasScheduleCapability

  return (
    <section className="flex max-w-3xl flex-col gap-6">
      <Heading level={2}>待处理改期申请</Heading>
      <ReviewPanel requests={requests} canReview={canReview} />
    </section>
  )
}
