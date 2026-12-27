import { pgEnum } from 'drizzle-orm/pg-core'

export const studentStatus = pgEnum('student_status', ['active', 'inactive', 'archived'])
export const enrollmentStatus = pgEnum('enrollment_status', ['active', 'dropped', 'completed'])
export const lessonStatus = pgEnum('lesson_status', ['scheduled', 'completed', 'canceled'])
export const attendanceStatus = pgEnum('attendance_status', [
  'present',
  'absent',
  'late',
  'excused',
])
export const noteVisibility = pgEnum('note_visibility', ['internal', 'shared']) // 'shared' reserved (Phase 4)
// --- RESERVED (Phase 7) — declared now so migrations are stable ---
export const rescheduleStatus = pgEnum('reschedule_status', [
  'pending',
  'approved',
  'rejected',
  'canceled',
])
export const paymentStatus = pgEnum('payment_status', ['pending', 'paid', 'refunded', 'void'])
// Phase 5: progress report lifecycle — draft (Claude-drafted, editable) → approved (teacher-locked)
export const reportStatus = pgEnum('report_status', ['draft', 'approved'])
// Phase 7a: how a portal user (Better Auth user.id) relates to a domain student — a guardian
// ('parent') or the student themselves ('student'). Drives the login-portal per-child scope.
export const portalRelationship = pgEnum('portal_relationship', ['parent', 'student'])
// Phase 7b: in-app notification kind. Declared up-front (reserved-enum style) so migrations stay
// stable — 'lesson_reminder' from the cron scan, 'reschedule_approved'/'reschedule_rejected' from
// the reschedule review outcome. Figma 路线图阶段二：'note_shared'/'report_published' 从课堂笔记
// 对外开放、报告定稿这两个事件生成（之前完全没有通知覆盖这两类事件）。
export const notificationType = pgEnum('notification_type', [
  'lesson_reminder',
  'reschedule_approved',
  'reschedule_rejected',
  'note_shared',
  'report_published',
])
// M3/M5 (R3 review)：admin_capability.capability 与 access_audit_log.action 原先是裸 text() +
// 读取端 `as` 断言，跟这个文件里另外 9 个闭集合字符串列的既有模式不一致——pgEnum 让 Drizzle 直接
// 推出 TS 联合类型（读取端不需要 unsafe cast），写入端还有 DB 级 CHECK 约束兜底（即便
// scripts/tests 走超级用户连接绕过了 forTenant，也绕不过列类型本身）。值必须和
// src/auth/admin-capability-labels.ts 的 ADMIN_CAPABILITIES / src/auth/access-audit.ts 的
// ACCESS_AUDIT_ACTIONS 手动保持同步——这两个常量数组本身就是“哪些值合法”的唯一事实来源,
// 这里只是把同一份事实也教给数据库。（ADMIN_CAPABILITIES 原本定义在 admin-capabilities.ts，
// 后来为了不让 server-only 把客户端组件拖下水而搬到了 admin-capability-labels.ts——前者现在
// 只剩重新导出，改能力值请改后者。）
export const adminCapabilityKind = pgEnum('admin_capability_kind', [
  'people',
  'courses',
  'schedule',
  'reports',
  'website',
  'exports',
])
export const accessAuditAction = pgEnum('access_audit_action', [
  'update_capabilities',
  'impersonate',
  'stop_impersonate',
  'deactivate_staff',
  'reactivate_staff',
])
