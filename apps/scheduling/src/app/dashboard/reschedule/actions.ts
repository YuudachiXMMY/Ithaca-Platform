'use server'

import * as Sentry from '@sentry/nextjs'
import { revalidatePath } from 'next/cache'
import { requireAuthContext } from '@/auth/context'
import { requirePermission } from '@/auth/authorize'
import { requireAdminCapability } from '@/auth/admin-capability-gate'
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
    Sentry.captureException(e)
    console.error('approveRescheduleRequest failed', e)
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
    Sentry.captureException(e)
    console.error('rejectRescheduleRequest failed', e)
    return { ok: false, error: e instanceof Error ? e.message : '拒绝失败' }
  }
}
