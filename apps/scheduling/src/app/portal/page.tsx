import { requireAuthContext } from '@/auth/context'
import { requirePermission } from '@/auth/authorize'
import { unreadCountForUserCore } from '@/lib/notification-core'
import { getPortalSchedule } from './data'
import { getPortalLearningProgress } from './home-data'
import { listNotifications } from './notifications/data'
import {
  currentWeekDays,
  filterByStudent,
  flattenLessons,
  lessonsInWeek,
  lessonsOnDay,
  markDaysWithLessons,
  nextLesson,
} from './home-view'
import { GreetingHeader } from './_home/greeting-header'
import { StudentFilter } from './_home/student-filter'
import { StatsGrid, type StatItem } from './_home/stats-grid'
import { UpNextCard } from './_home/up-next-card'
import { SchedulePanel } from './_home/schedule-panel'
import { LearningPanel } from './_home/learning-panel'
import { UpdatesPanel } from './_home/updates-panel'

// 门户首页(家长/学生视角):对齐 Figma 重设计稿的门户首页场景——统计卡、"下一节课"卡片、
// 本周课表面板、学习进度面板(只读已审核报告快照)、最新动态面板。
// 取数边界:getPortalSchedule 的签名不变(/portal/reschedule 也在用);home-view.ts 的派生函数
// 全部基于已经取到的 PortalCard[],不发新查询。
export default async function PortalPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string; day?: string }>
}) {
  const ctx = await requireAuthContext()
  requirePermission(ctx, { lesson: ['read'] })

  const { child, day } = await searchParams
  const selectedChild = child ?? null

  const [cards, progress, notifications, unreadCount] = await Promise.all([
    getPortalSchedule(ctx),
    getPortalLearningProgress(ctx),
    listNotifications(ctx).then((rows) => rows.slice(0, 5)),
    unreadCountForUserCore(ctx),
  ])

  if (cards.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <p className="font-display text-xl font-semibold text-ink">暂无关联学生</p>
        <p className="mt-2 text-sm text-ink-muted">请联系机构为您关联学生账号。</p>
      </div>
    )
  }

  const now = new Date()
  const allLessons = flattenLessons(cards)
  const lessons = filterByStudent(allLessons, selectedChild)

  const days = markDaysWithLessons(currentWeekDays(now), lessons)
  const todayIso = days.find((d) => d.isToday)!.date
  const selectedDay = day && days.some((d) => d.date === day) ? day : todayIso
  const dayLessons = lessonsOnDay(lessons, selectedDay)

  const stats: StatItem[] = [
    { label: '关联学生', value: String(cards.length) },
    { label: '本周课节', value: String(lessonsInWeek(lessons, days).length) },
    { label: '未读通知', value: String(unreadCount) },
    { label: '已审核进度报告', value: String(progress.length) },
  ]

  return (
    <div>
      <GreetingHeader now={now} />
      <StudentFilter cards={cards} selectedChild={selectedChild} />
      <StatsGrid stats={stats} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.9fr_1fr]">
        <div className="flex flex-col gap-5">
          <UpNextCard lesson={nextLesson(lessons, now)} />
          <SchedulePanel
            days={days}
            selectedDay={selectedDay}
            lessons={dayLessons}
            selectedChild={selectedChild}
          />
        </div>
        <div className="flex flex-col gap-5">
          <LearningPanel progress={progress} />
          <UpdatesPanel notifications={notifications} />
        </div>
      </div>
    </div>
  )
}
