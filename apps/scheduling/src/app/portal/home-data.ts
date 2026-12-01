import 'server-only'
import { and, eq, inArray } from 'drizzle-orm'
import { forTenant } from '@/db/tenant'
import { requireConsent, resolveLinkedStudentIds } from '@/auth/portal'
import { progressReport, student, classSection, course } from '@/db/schema'
import { sectionDisplayName } from '@/lib/ical-feed'
import type { AuthContext } from '@/auth/context'

export interface SubjectProgress {
  key: string
  label: string
  studentId: string
  studentName: string
  /** 0..1,来自已审核报告 statsSnapshot.attendance.rate 的冻结快照,不是实时聚合。 */
  rate: number
  periodEnd: string | null
}

const WHOLE_SCHEDULE_LABEL = '全程'
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null)

// 门户首页"学习进度"面板的数据源——方案 B:只读已审核通过的进度报告快照
// (progressReport.statsSnapshot.attendance),与系统"草稿→审核→锁定才给家长看"的产品原则一致,
// 不另开一条绕过审核直查 attendance 表的路径。机构还没有任何已审核报告时返回 []。
// 查询形状与 src/app/portal/reports/data.ts 的 getPortalReports 同构(forTenant 单表,
// 手动解析 section→course 而不是 join)——那个文件本身不改。
export async function getPortalLearningProgress(ctx: AuthContext): Promise<SubjectProgress[]> {
  await requireConsent(ctx)

  const ids = await resolveLinkedStudentIds(ctx)
  if (ids.length === 0) return []

  const rows = await forTenant(ctx).select(
    progressReport,
    and(inArray(progressReport.studentId, ids), eq(progressReport.status, 'approved')),
  )
  if (rows.length === 0) return []

  const students = await forTenant(ctx).select(student, inArray(student.id, ids))
  const nameOf = new Map(students.map((s) => [s.id, s.name]))

  const sectionIds = [...new Set(rows.map((r) => r.sectionId).filter((s): s is string => !!s))]
  const labelBySection = new Map<string, string>()
  if (sectionIds.length > 0) {
    const secs = await forTenant(ctx).select(classSection, inArray(classSection.id, sectionIds))
    const courseIds = [...new Set(secs.map((s) => s.courseId))]
    const courses =
      courseIds.length > 0 ? await forTenant(ctx).select(course, inArray(course.id, courseIds)) : []
    const titleOf = new Map(courses.map((c) => [c.id, c.title]))
    for (const s of secs) {
      labelBySection.set(s.id, sectionDisplayName(titleOf.get(s.courseId) ?? '', s.name))
    }
  }

  // 每个(学生, 科目)桶只保留最新一份已审核报告。
  const latestByBucket = new Map<string, (typeof rows)[number]>()
  for (const r of rows) {
    const key = `${r.studentId}:${r.sectionId ?? 'whole'}`
    const existing = latestByBucket.get(key)
    if (!existing || r.createdAt.getTime() > existing.createdAt.getTime()) {
      latestByBucket.set(key, r)
    }
  }

  return [...latestByBucket.values()]
    .filter((r) => r.statsSnapshot)
    .map((r) => ({
      key: `${r.studentId}:${r.sectionId ?? 'whole'}`,
      label: r.sectionId ? (labelBySection.get(r.sectionId) ?? r.sectionId) : WHOLE_SCHEDULE_LABEL,
      studentId: r.studentId,
      studentName: nameOf.get(r.studentId) ?? r.studentId,
      rate: r.statsSnapshot!.attendance.rate,
      periodEnd: day(r.periodEnd),
    }))
    .sort((a, b) => b.rate - a.rate)
}
