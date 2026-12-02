import 'server-only'
import { and, desc, eq, inArray, isNull, lt } from 'drizzle-orm'
import { DateTime } from 'luxon'
import type { AuthContext } from '@/auth/context'
import { forTenant } from '@/db/tenant'
import { notification, enrollment, portalLink, lesson } from '@/db/schema'
import { APP_TIME_ZONE } from '@/lib/timezone'
import { sendPushToUserCore } from '@/lib/push-core'
import { isUniqueViolation } from '@/lib/errors'

// P7b: notification store core. Headless (ctx-in, no requireAuthContext/revalidatePath) so the cron
// scan and the reschedule cores can call it directly and it stays DB-integration-testable. Web Push
// is fired best-effort AFTER the row is written — a push failure never aborts the persisted write.
export type Notification = typeof notification.$inferSelect
type NotificationType = Notification['type']
type LessonRow = typeof lesson.$inferSelect

export interface CreateNotificationInput {
  userId: string
  type: NotificationType
  title: string
  body?: string | null
  url?: string | null
  lessonId?: string | null
  studentId?: string | null
  dedupeKey?: string | null
}

// Insert one notification. When `dedupeKey` is set, at most one row per (tenant, dedupeKey) is
// written: a pre-check short-circuits the common case and a 23505 catch is the race backstop
// (uq_notification_dedupe). Returns the created row, or null when deduped.
export async function createNotificationCore(
  ctx: AuthContext,
  input: CreateNotificationInput,
): Promise<Notification | null> {
  if (input.dedupeKey) {
    const existing = await forTenant(ctx).select(
      notification,
      eq(notification.dedupeKey, input.dedupeKey),
    )
    if (existing.length > 0) return null
  }
  try {
    const [row] = await forTenant(ctx).insert(notification, {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      url: input.url ?? null,
      lessonId: input.lessonId ?? null,
      studentId: input.studentId ?? null,
      dedupeKey: input.dedupeKey ?? null,
    })
    return row ?? null
  } catch (e) {
    if (input.dedupeKey && isUniqueViolation(e)) return null // lost the race — already delivered
    throw e
  }
}

// Newest-first, capped at NOTIFICATION_PAGE_SIZE. Ordering + limit run in SQL (idx_notification_tenant_
// user_read covers the userId scan) so a long-lived recipient's full history is never loaded into memory.
const NOTIFICATION_PAGE_SIZE = 100
export async function listNotificationsForUserCore(ctx: AuthContext): Promise<Notification[]> {
  return await forTenant(ctx)
    .select(notification, eq(notification.userId, ctx.userId))
    .orderBy(desc(notification.createdAt))
    .limit(NOTIFICATION_PAGE_SIZE)
}

// SQL COUNT(*), not a row fetch — this runs on EVERY dashboard/portal layout render (the unread badge),
// so it must stay O(1)-payload regardless of how many notifications the user has accumulated.
export async function unreadCountForUserCore(ctx: AuthContext): Promise<number> {
  return forTenant(ctx).count(
    notification,
    and(eq(notification.userId, ctx.userId), isNull(notification.readAt)),
  )
}

// Retention: the reminder scan writes a row per (lesson, offset, recipient) and nothing else ever
// deletes them, so the table would grow unbounded. The cron prunes anything older than
// NOTIFICATION_RETENTION_DAYS — a 90-day-old notification is stale by any measure (its deep-linked
// lesson has long passed) — keeping the table bounded. `now` is injected for testability. Returns the
// number of rows removed.
const NOTIFICATION_RETENTION_DAYS = 90
export async function pruneOldNotificationsCore(
  ctx: AuthContext,
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60 * 1000)
  const removed = await forTenant(ctx).deleteWhere(notification, lt(notification.createdAt, cutoff))
  return removed.length
}

// Mark one notification read. Defense-in-depth: a user may only mark their OWN — a foreign id
// (or missing row) throws, so the action surfaces "通知不存在" rather than silently touching nothing.
export async function markNotificationReadCore(
  ctx: AuthContext,
  id: string,
): Promise<Notification> {
  const row = await forTenant(ctx).findById(notification, id)
  if (!row || row.userId !== ctx.userId) throw new Error('通知不存在')
  const [updated] = await forTenant(ctx).update(notification, id, {
    readAt: new Date(),
  })
  return updated
}

// Mark every unread notification of the current user read; returns how many were flipped. One bulk
// UPDATE (PERF2) instead of a select + per-row update loop (N+1). The predicate matches only this
// user's own still-unread rows and updateWhereMany always AND-s the tenant scope, so the flip can
// never reach another user's or tenant's rows.
export async function markAllReadCore(ctx: AuthContext): Promise<number> {
  const rows = await forTenant(ctx).updateWhereMany(
    notification,
    // both operands are defined, so and() is never undefined here (updateWhereMany requires SQL)
    and(eq(notification.userId, ctx.userId), isNull(notification.readAt))!,
    { readAt: new Date() },
  )
  return rows.length
}

// Who to notify about a lesson: its teacher ∪ the portal users linked to its actively-enrolled
// students. Deduped; falsy ids dropped. Guards the empty `inArray` (invalid SQL).
export async function resolveLessonRecipientsCore(
  ctx: AuthContext,
  lessonRow: LessonRow,
): Promise<string[]> {
  const recipients = new Set<string>()
  if (lessonRow.teacherId) recipients.add(lessonRow.teacherId)

  const enrolls = await forTenant(ctx).select(
    enrollment,
    and(eq(enrollment.sectionId, lessonRow.sectionId), eq(enrollment.status, 'active')),
  )
  const studentIds = [...new Set(enrolls.map((e) => e.studentId))]
  if (studentIds.length > 0) {
    const links = await forTenant(ctx).select(portalLink, inArray(portalLink.studentId, studentIds))
    for (const l of links) if (l.userId) recipients.add(l.userId)
  }
  return [...recipients]
}

// Batch form of resolveLessonRecipientsCore for the reminder scan's hot path (PERF10): resolve the
// recipient set of MANY lessons with a fixed 2 queries total instead of 2 per lesson (N+1). Semantics
// are identical to the per-lesson version — teacher ∪ portal users of the section's active students,
// deduped per lesson, falsy ids dropped, empty inArray guarded — only the recipient array's order may
// differ (it's a set, so callers treat it order-independently). Returns lesson.id → recipients[].
export async function resolveLessonRecipientsBatchCore(
  ctx: AuthContext,
  lessons: LessonRow[],
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>()
  if (lessons.length === 0) return result

  // ONE enrollment query for every section touched by the batch → section → active studentIds.
  const sectionIds = [...new Set(lessons.map((l) => l.sectionId).filter(Boolean))]
  const studentsBySection = new Map<string, string[]>()
  const allStudentIds = new Set<string>()
  if (sectionIds.length > 0) {
    const enrolls = await forTenant(ctx).select(
      enrollment,
      and(inArray(enrollment.sectionId, sectionIds), eq(enrollment.status, 'active')),
    )
    for (const e of enrolls) {
      const list = studentsBySection.get(e.sectionId)
      if (list) list.push(e.studentId)
      else studentsBySection.set(e.sectionId, [e.studentId])
      allStudentIds.add(e.studentId)
    }
  }

  // ONE portalLink query for every active student in the batch → student → portal userIds.
  const usersByStudent = new Map<string, string[]>()
  if (allStudentIds.size > 0) {
    const links = await forTenant(ctx).select(
      portalLink,
      inArray(portalLink.studentId, [...allStudentIds]),
    )
    for (const l of links) {
      if (!l.userId) continue
      const list = usersByStudent.get(l.studentId)
      if (list) list.push(l.userId)
      else usersByStudent.set(l.studentId, [l.userId])
    }
  }

  for (const lessonRow of lessons) {
    const recipients = new Set<string>()
    if (lessonRow.teacherId) recipients.add(lessonRow.teacherId)
    for (const studentId of studentsBySection.get(lessonRow.sectionId) ?? []) {
      for (const userId of usersByStudent.get(studentId) ?? []) recipients.add(userId)
    }
    result.set(lessonRow.id, [...recipients])
  }
  return result
}

function fmtLessonTime(startAt: Date | null): string {
  if (!startAt) return ''
  return DateTime.fromJSDate(startAt, { zone: 'utc' })
    .setZone(APP_TIME_ZONE)
    .toFormat('MM月dd日 HH:mm')
}

// Portal (parent/student) userIds linked to ONE student. Unlike resolveLessonRecipientsCore (which
// flattens a whole section's recipients into one deduped list for a class-wide reminder), note-shared
// and report-published events are inherently PER-STUDENT — a family update is tied to exactly one
// child, even when the underlying note/report is visible to a whole class — so callers need the
// student-keyed userId list, not the flattened set.
async function resolvePortalUsersForStudent(
  ctx: AuthContext,
  studentId: string,
): Promise<string[]> {
  const links = await forTenant(ctx).select(portalLink, eq(portalLink.studentId, studentId))
  return [...new Set(links.map((l) => l.userId).filter((id): id is string => !!id))]
}

// Figma 路线图阶段二：课堂笔记「对外开放」时通知家长/学生——之前这个事件完全没有通知覆盖。只在
// upsertSharedNoteCore 检测到 internal→shared 这次真实转换时调用一次；常规编辑(仍是 shared)不应
//重复提醒，所以转换判断留在调用方，这里只管「已确定要通知」之后的落库 + best-effort push。一节课可能
// 有多个在读学生（甚至同一家长的多个孩子都在读），所以按「在读学生」逐个解析 portalLink 用户，每个
// (学生, 家长/学生账号) 一条，dedupeKey 以 lessonId+studentId+userId 为粒度——必须带上 userId：
// 同一个学生可以关联多个门户账号(如父母双方各自开通家长号)，dedupeKey 的唯一约束是
// (tenant, dedupeKey)，不含 userId 的话第二个账号的插入会被第一个账号的那次"去重"命中，
// 静默收不到通知(安全审查 2026-12-02 发现)。
export async function notifyNoteSharedCore(ctx: AuthContext, lessonRow: LessonRow): Promise<void> {
  const title = '课堂笔记已共享'
  const body = `课节:${fmtLessonTime(lessonRow.startAt)}`
  const enrolls = await forTenant(ctx).select(
    enrollment,
    and(eq(enrollment.sectionId, lessonRow.sectionId), eq(enrollment.status, 'active')),
  )
  for (const e of enrolls) {
    const userIds = await resolvePortalUsersForStudent(ctx, e.studentId)
    for (const userId of userIds) {
      const created = await createNotificationCore(ctx, {
        userId,
        type: 'note_shared',
        title,
        body,
        url: '/portal/notes',
        lessonId: lessonRow.id,
        studentId: e.studentId,
        dedupeKey: `note:${lessonRow.id}:${e.studentId}:${userId}`,
      })
      if (created) {
        try {
          await sendPushToUserCore(ctx, userId, { title, body, url: '/portal/notes' })
        } catch {
          // best-effort — a push failure must not undo the persisted notification
        }
      }
    }
  }
}

// Figma 路线图阶段二：报告定稿(approved)时通知家长/学生——之前这个事件也完全没有通知覆盖。只在
// approveReportCore 把状态从 draft 转为 approved 的那一次调用（该转换本身已经是一次性的——
// approveReportCore 对已 approved 的报告会先报错，不会重入），因此这里不需要再做转换判断。
// dedupeKey 同样必须带上 userId，理由见 notifyNoteSharedCore 上的注释。
export async function notifyReportPublishedCore(
  ctx: AuthContext,
  report: { id: string; studentId: string },
): Promise<void> {
  const title = '新的进度报告已发布'
  const userIds = await resolvePortalUsersForStudent(ctx, report.studentId)
  for (const userId of userIds) {
    const created = await createNotificationCore(ctx, {
      userId,
      type: 'report_published',
      title,
      url: '/portal/reports',
      studentId: report.studentId,
      dedupeKey: `report:${report.id}:${report.studentId}:${userId}`,
    })
    if (created) {
      try {
        await sendPushToUserCore(ctx, userId, { title, url: '/portal/reports' })
      } catch {
        // best-effort — a push failure must not undo the persisted notification
      }
    }
  }
}

// Emit a reschedule-outcome notification to the requester (parent/student) and the lesson's teacher,
// then fire best-effort push. Recipients get a deep link to their own center (portal vs dashboard);
// the layout role guards self-correct a mismatched link. Never throws a push error to the caller.
export async function notifyRescheduleOutcomeCore(
  ctx: AuthContext,
  req: {
    id: string
    requestedById: string | null
    studentId: string | null
    reviewNote: string | null
  },
  lessonRow: LessonRow,
  outcome: 'approved' | 'rejected',
): Promise<void> {
  const type: NotificationType =
    outcome === 'approved' ? 'reschedule_approved' : 'reschedule_rejected'
  const title = outcome === 'approved' ? '改期申请已通过' : '改期申请未通过'
  const body =
    outcome === 'approved'
      ? `新时间:${fmtLessonTime(lessonRow.startAt)}`
      : req.reviewNote
        ? `原因:${req.reviewNote}`
        : '老师未通过本次改期申请'

  const targets: { userId: string; url: string }[] = []
  if (req.requestedById) targets.push({ userId: req.requestedById, url: '/portal/notifications' })
  if (lessonRow.teacherId)
    targets.push({ userId: lessonRow.teacherId, url: '/dashboard/notifications' })

  const seen = new Set<string>()
  for (const t of targets) {
    if (seen.has(t.userId)) continue
    seen.add(t.userId)
    const created = await createNotificationCore(ctx, {
      userId: t.userId,
      type,
      title,
      body,
      url: t.url,
      lessonId: lessonRow.id,
      studentId: req.studentId ?? null,
      // P7b 防御性加固:对齐 reminder-core.ts 的幂等写法。状态机本身已保证 approve/reject 只会
      // 对同一个 request 调用一次，这里补 dedupeKey 只是防止未来的重试/重入悄悄产生重复通知。
      dedupeKey: `reschedule:${req.id}:${outcome}:${t.userId}`,
    })
    if (created) {
      try {
        await sendPushToUserCore(ctx, t.userId, { title, body, url: t.url })
      } catch {
        // best-effort — a push failure must not undo the persisted notification
      }
    }
  }
}
