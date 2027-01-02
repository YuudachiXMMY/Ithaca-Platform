'use server'

import * as Sentry from '@sentry/nextjs'
import { revalidatePath } from 'next/cache'
import { requireAuthContext } from '@/auth/context'
import { requirePermission } from '@/auth/authorize'
import { requireAdminCapability } from '@/auth/admin-capability-gate'
import { BusinessError } from '@/lib/errors'
import {
  approveRescheduleRequestCore,
  rejectRescheduleRequestCore,
  type ApproveResult,
  type RescheduleRequestRow,
} from '@/lib/reschedule-core'

// Teacher/admin review actions. Approve returns the core's ApproveResult union verbatim so the panel
// can render conflicts + 建议时段 on a soft double-booking (the request stays pending) instead of
// assuming success. Both actions revalidate the review list; approve ALSO revalidates the calendar
// because a successful approve MOVES the lesson via rescheduleLessonCore.
export type ApproveActionResult = ApproveResult | { ok: false; error: string }
export type RejectActionResult =
  { ok: true; request: RescheduleRequestRow } | { ok: false; error: string }

export async function approveRescheduleRequest(id: string): Promise<ApproveActionResult> {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { rescheduleRequest: ['approve'] })
  // 'schedule' capability's own label says "查看排课并审批调课申请" — the checkpoint was
  // originally wired into courses/schedule/reports but missed this parallel approval surface,
  // so revoking 'schedule' from an admin had no effect here (org-RBAC rescheduleRequest
  // permission alone let them keep approving/rejecting).
  await requireAdminCapability(ctx, 'schedule')
  try {
    const res = await approveRescheduleRequestCore(ctx, id)
    if (res.ok) {
      revalidatePath('/dashboard/reschedule')
      revalidatePath('/dashboard/schedule')
    }
    return res
  } catch (e) {
    console.error('approveRescheduleRequest failed', e)
    // 并发审批的竞态(另一方先批准/拒绝，这边的 compare-and-set 落空)在 core 里表现为
    // BusinessError('申请已处理')，是预期的业务分支——过滤掉再上报，否则每次正常竞态都会在
    // Sentry 里响一次(同一模式见 lib/errors.ts toPortalActionError，以及 0cec6ce 对其余 6 个
    // action 文件的修复)。
    if (e instanceof BusinessError) return { ok: false, error: e.message }
    Sentry.captureException(e)
    return { ok: false, error: e instanceof Error ? e.message : '审批失败' }
  }
}

export async function rejectRescheduleRequest(
  id: string,
  note?: string,
): Promise<RejectActionResult> {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { rescheduleRequest: ['reject'] })
  await requireAdminCapability(ctx, 'schedule')
  try {
    const row = await rejectRescheduleRequestCore(ctx, id, note)
    revalidatePath('/dashboard/reschedule')
    return { ok: true, request: row }
  } catch (e) {
    console.error('rejectRescheduleRequest failed', e)
    // 同上：并发拒绝/批准竞态落空时 core 抛的是 BusinessError('申请已处理')，不是真实异常。
    if (e instanceof BusinessError) return { ok: false, error: e.message }
    Sentry.captureException(e)
    return { ok: false, error: e instanceof Error ? e.message : '拒绝失败' }
  }
}
