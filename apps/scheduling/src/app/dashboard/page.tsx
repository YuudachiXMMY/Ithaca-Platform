import { DateTime } from 'luxon'
import { requireAuthContext } from '@/auth/context'
import { sectionIdsForActor } from '@/auth/scope'
import { APP_TIME_ZONE } from '@/lib/timezone'
import { getUpcomingLessons, getAttendanceTodo, getReportDrafts } from './home-data'
import { UpcomingLessonsCard } from './_home/upcoming-lessons-card'
import { AttendanceTodoCard } from './_home/attendance-todo-card'
import { ReportDraftsCard } from './_home/report-drafts-card'

// Figma 路线图阶段一「老师首页待办」:section-scoped 角色(teacher/assistant)看到下节课/未来课、
// 考勤待办、报告草稿三块(哪怕暂无自己的班级——三张卡各自的空状态已经够用,不需要退回占位页);
// owner/admin/平台超管(sectionIdsForActor 返回 'all')没有"自己教的班级"这个概念,保留原有的
// 租户/角色占位信息——不把老师待办套在管理者身上。
export default async function DashboardPage() {
  const ctx = await requireAuthContext()
  const sectionIds = await sectionIdsForActor(ctx)

  if (sectionIds === 'all') {
    return (
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">仪表盘</h2>
        <p className="text-sm text-neutral-600">
          当前机构：<code className="rounded bg-neutral-100 px-1">{ctx.tenantId}</code>
        </p>
        <p className="text-sm text-neutral-600">
          角色：<code className="rounded bg-neutral-100 px-1">{ctx.role}</code>
        </p>
      </section>
    )
  }

  const now = new Date()
  const window = {
    from: now,
    to: DateTime.now().setZone(APP_TIME_ZONE).plus({ days: 7 }).toJSDate(),
  }
  const [upcoming, attendanceTodo, reportDrafts] = await Promise.all([
    getUpcomingLessons(ctx, sectionIds, window),
    getAttendanceTodo(ctx, sectionIds, now),
    getReportDrafts(ctx, sectionIds),
  ])

  return (
    <div className="flex flex-col gap-5">
      <h2 className="font-display text-ink text-lg font-bold">我的教学待办</h2>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.9fr_1fr]">
        <div className="flex flex-col gap-5">
          <UpcomingLessonsCard lessons={upcoming} />
          <AttendanceTodoCard items={attendanceTodo} />
        </div>
        <ReportDraftsCard items={reportDrafts} />
      </div>
    </div>
  )
}
