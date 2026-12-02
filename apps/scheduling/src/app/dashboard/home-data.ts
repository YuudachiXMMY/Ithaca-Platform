import 'server-only'
import { and, eq, gte, inArray, lt, lte, ne } from 'drizzle-orm'
import { forTenant } from '@/db/tenant'
import {
  classSection,
  course,
  lesson,
  attendance,
  enrollment,
  progressReport,
  student,
} from '@/db/schema'
import type { AuthContext } from '@/auth/context'
import { sectionIdsForActor } from '@/auth/scope'
import { sectionDisplayName } from '@/lib/ical-feed'

export interface UpcomingLesson {
  id: string
  sectionId: string
  sectionLabel: string
  title: string | null
  startAt: Date
  endAt: Date
  location: string | null
}

export interface AttendanceTodoItem {
  lessonId: string
  sectionId: string
  sectionLabel: string
  title: string | null
  startAt: Date
  endAt: Date
  missingCount: number
}

export interface ReportDraftItem {
  reportId: string
  studentId: string
  studentName: string
  title: string | null
  updatedAt: Date
}

// 老师首页待办的漏录考勤回溯窗口。路线图没给硬指标——定 14 天是为了不让"考勤待办"无界堆积
// （一节从未补录的老课次会永远挂在列表里），同时覆盖绝大多数"刚结束就该补录"的场景。
const ATTENDANCE_LOOKBACK_DAYS = 14

// 自防御：按本仓库 teach/[sectionId]/data.ts 的惯例（requireOwnedSection「not only transitive」、
// actorOwnsLesson 在每个 lesson 级 action 里独立复查）——下面三个导出函数都不该只信调用方传来的
// sectionIds。与 sectionIdsForActor(ctx) 的真实归属取交集，这样即便未来有新调用方（Server Action /
// MCP 工具 / 路由）没先做这一步就直接传 id 进来，也不会读到别的老师的班级数据。
async function ownedSubset(ctx: AuthContext, sectionIds: string[]): Promise<string[]> {
  if (sectionIds.length === 0) return []
  const owned = await sectionIdsForActor(ctx)
  if (owned === 'all') return sectionIds
  const ownedSet = new Set(owned)
  return sectionIds.filter((id) => ownedSet.has(id))
}

// 班级 id → "课程名 · 班级名" 展示文案。镜像 portal/home-data.ts 的同名逻辑（唯一的真相来源在那边的
// 注释里讲过为什么不 join，这里保持同一手动拼接方式，避免两处漂移成不同的展示规则）。
async function sectionLabels(ctx: AuthContext, sectionIds: string[]): Promise<Map<string, string>> {
  const labelBySection = new Map<string, string>()
  if (sectionIds.length === 0) return labelBySection
  const secs = await forTenant(ctx).select(classSection, inArray(classSection.id, sectionIds))
  const courseIds = [...new Set(secs.map((s) => s.courseId))]
  const courses =
    courseIds.length > 0 ? await forTenant(ctx).select(course, inArray(course.id, courseIds)) : []
  const titleOf = new Map(courses.map((c) => [c.id, c.title]))
  for (const s of secs) {
    labelBySection.set(s.id, sectionDisplayName(titleOf.get(s.courseId) ?? '', s.name))
  }
  return labelBySection
}

// 路线图阶段一 ·「接下来 7 天内按开课时间排序的课程」。`sectionIds` 由调用方通过
// sectionIdsForActor(ctx) 解出（本人所教班级），这里只负责按这组 id 过滤 + 排序，不重新判定归属。
export async function getUpcomingLessons(
  ctx: AuthContext,
  sectionIds: string[],
  window: { from: Date; to: Date },
): Promise<UpcomingLesson[]> {
  const ids = await ownedSubset(ctx, sectionIds)
  if (ids.length === 0) return []
  const rows = await forTenant(ctx).select(
    lesson,
    and(
      inArray(lesson.sectionId, ids),
      ne(lesson.status, 'canceled'),
      gte(lesson.startAt, window.from),
      lte(lesson.startAt, window.to),
    ),
  )
  const labelBySection = await sectionLabels(ctx, ids)
  return rows
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
    .map((l) => ({
      id: l.id,
      sectionId: l.sectionId,
      sectionLabel: labelBySection.get(l.sectionId) ?? l.sectionId,
      title: l.title,
      startAt: l.startAt,
      endAt: l.endAt,
      location: l.location,
    }))
}

// 路线图阶段一 ·「已结束、且名单中至少一人未录考勤的课次」。没有名单的课次不计作漏录；迟到/请假/
// 缺席都是有效记录（只要有一行就算"已录"），全班录完则从结果中消失——任务从已保存的记录推导，不
// 维护第二份任务状态。
export async function getAttendanceTodo(
  ctx: AuthContext,
  sectionIds: string[],
  now: Date,
): Promise<AttendanceTodoItem[]> {
  const ids = await ownedSubset(ctx, sectionIds)
  if (ids.length === 0) return []
  const lookbackFrom = new Date(now.getTime() - ATTENDANCE_LOOKBACK_DAYS * 24 * 60 * 60 * 1000)
  const lessons = await forTenant(ctx).select(
    lesson,
    and(
      inArray(lesson.sectionId, ids),
      ne(lesson.status, 'canceled'),
      gte(lesson.startAt, lookbackFrom),
      lt(lesson.endAt, now),
    ),
  )
  if (lessons.length === 0) return []

  const lessonIds = lessons.map((l) => l.id)
  const [enrollRows, attRows] = await Promise.all([
    forTenant(ctx).select(
      enrollment,
      and(inArray(enrollment.sectionId, ids), eq(enrollment.status, 'active')),
    ),
    forTenant(ctx).select(attendance, inArray(attendance.lessonId, lessonIds)),
  ])

  const rosterBySection = new Map<string, Set<string>>()
  for (const e of enrollRows) {
    const set = rosterBySection.get(e.sectionId) ?? new Set<string>()
    set.add(e.studentId)
    rosterBySection.set(e.sectionId, set)
  }

  const recordedByLesson = new Map<string, Set<string>>()
  for (const a of attRows) {
    const set = recordedByLesson.get(a.lessonId) ?? new Set<string>()
    set.add(a.studentId)
    recordedByLesson.set(a.lessonId, set)
  }

  const labelBySection = await sectionLabels(ctx, ids)

  const items: AttendanceTodoItem[] = []
  for (const l of lessons) {
    const roster = rosterBySection.get(l.sectionId)
    if (!roster || roster.size === 0) continue // 没有名单的课次不计作漏录
    const recorded = recordedByLesson.get(l.id) ?? new Set<string>()
    const missingCount = [...roster].filter((id) => !recorded.has(id)).length
    if (missingCount === 0) continue // 全班录完 → 移出待办
    items.push({
      lessonId: l.id,
      sectionId: l.sectionId,
      sectionLabel: labelBySection.get(l.sectionId) ?? l.sectionId,
      title: l.title,
      startAt: l.startAt,
      endAt: l.endAt,
      missingCount,
    })
  }
  return items.sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
}

// 路线图阶段一 ·「按最近编辑时间排序的报告草稿」。scope 与既有 getSectionReports/
// getReportsPageData（底层都是 studentIdsForActor）一致——按在读名单归属，不按报告的 sectionId
// （报告可能是 sectionId=null 的"全程"报告，也可能由另一位共同授课的老师创建），发布后(approved)
// 即从结果中消失。AZ3：studentIdsForActor 在"在读名单"之外还 UNION 了"本人创建但还没选课的学生"
// （student:create 插入时不带 enrollment，否则这类学生对创建者永久不可见）——这里同样要 UNION
// 上这一支，否则这类学生的报告草稿会出现在 /dashboard/reports 却在首页待办卡片里静默消失。
export async function getReportDrafts(
  ctx: AuthContext,
  sectionIds: string[],
): Promise<ReportDraftItem[]> {
  const ids = await ownedSubset(ctx, sectionIds)
  const [rosterRows, createdRows] = await Promise.all([
    ids.length > 0
      ? forTenant(ctx).select(
          enrollment,
          and(inArray(enrollment.sectionId, ids), eq(enrollment.status, 'active')),
        )
      : Promise.resolve([]),
    forTenant(ctx).select(student, eq(student.createdBy, ctx.userId)),
  ])
  const studentIds = [
    ...new Set([...rosterRows.map((r) => r.studentId), ...createdRows.map((s) => s.id)]),
  ]
  if (studentIds.length === 0) return []

  const rows = await forTenant(ctx).select(
    progressReport,
    and(inArray(progressReport.studentId, studentIds), eq(progressReport.status, 'draft')),
  )
  if (rows.length === 0) return []

  const students = await forTenant(ctx).select(student, inArray(student.id, studentIds))
  const nameOf = new Map(students.map((s) => [s.id, s.name]))

  return rows
    .map((r) => ({
      reportId: r.id,
      studentId: r.studentId,
      studentName: nameOf.get(r.studentId) ?? r.studentId,
      title: r.title,
      updatedAt: r.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
}
