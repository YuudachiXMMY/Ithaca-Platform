// 纯函数:从已经取到的 PortalCard[] 派生门户首页要渲染的形状(下一节课/本周课表/问候语)。
// 不发新查询,不碰数据库——日期/时区统一走 luxon + APP_TIME_ZONE,和仓库里其它地方一致。
import { DateTime } from 'luxon'
import { APP_TIME_ZONE } from '@/lib/timezone'
import type { FeedLesson } from '@/lib/ical-feed'
import type { PortalCard } from './data'

export interface LessonWithStudent extends FeedLesson {
  studentId: string
  studentName: string
}

export interface WeekDay {
  /** ISO yyyy-MM-dd,同时也是 ?day= 的取值 */
  date: string
  weekdayLabel: string
  dayOfMonth: number
  isToday: boolean
  hasLesson: boolean
}

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

export function flattenLessons(cards: PortalCard[]): LessonWithStudent[] {
  return cards
    .flatMap((c) =>
      c.lessons.map((l) => ({ ...l, studentId: c.studentId, studentName: c.studentName })),
    )
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
}

export function filterByStudent(
  lessons: LessonWithStudent[],
  studentId: string | null,
): LessonWithStudent[] {
  if (!studentId) return lessons
  return lessons.filter((l) => l.studentId === studentId)
}

export function nextLesson(lessons: LessonWithStudent[], now: Date): LessonWithStudent | null {
  const upcoming = lessons.filter((l) => l.startAt.getTime() >= now.getTime())
  return upcoming[0] ?? null
}

// 本周(周一为首日,APP_TIME_ZONE 口径)7 天,不含是否有课——那一步由 markDaysWithLessons 补上,
// 这样"今天是哪天"和"哪天有课"分两步算,互不影响各自的可测性。
export function currentWeekDays(now: Date): WeekDay[] {
  const today = DateTime.fromJSDate(now).setZone(APP_TIME_ZONE).startOf('day')
  const monday = today.minus({ days: (today.weekday + 6) % 7 })
  return Array.from({ length: 7 }, (_, i) => {
    const d = monday.plus({ days: i })
    return {
      date: d.toISODate()!,
      weekdayLabel: WEEKDAY_LABELS[i]!,
      dayOfMonth: d.day,
      isToday: d.hasSame(today, 'day'),
      hasLesson: false,
    }
  })
}

// 与 currentWeekDays 同一套"周一为首日"算法，但返回 UTC 边界 [本周一 00:00, 下周一 00:00) 而不是
// 7 个 WeekDay——给 .ics 导出用，导出端要的是可以直接喂进 SQL 查询窗口的 Date，不是展示用的日期串。
export function currentWeekWindow(now: Date): { from: Date; to: Date } {
  const today = DateTime.fromJSDate(now).setZone(APP_TIME_ZONE).startOf('day')
  const monday = today.minus({ days: (today.weekday + 6) % 7 })
  return { from: monday.toUTC().toJSDate(), to: monday.plus({ days: 7 }).toUTC().toJSDate() }
}

export function markDaysWithLessons(days: WeekDay[], lessons: LessonWithStudent[]): WeekDay[] {
  const datesWithLessons = new Set(
    lessons.map((l) => DateTime.fromJSDate(l.startAt).setZone(APP_TIME_ZONE).toISODate()),
  )
  return days.map((d) => ({ ...d, hasLesson: datesWithLessons.has(d.date) }))
}

export function lessonsOnDay(lessons: LessonWithStudent[], isoDate: string): LessonWithStudent[] {
  return lessons.filter(
    (l) => DateTime.fromJSDate(l.startAt).setZone(APP_TIME_ZONE).toISODate() === isoDate,
  )
}

export function lessonsInWeek(lessons: LessonWithStudent[], days: WeekDay[]): LessonWithStudent[] {
  const dates = new Set(days.map((d) => d.date))
  return lessons.filter((l) =>
    dates.has(DateTime.fromJSDate(l.startAt).setZone(APP_TIME_ZONE).toISODate()!),
  )
}

export function greetingPeriod(now: Date): string {
  const hour = DateTime.fromJSDate(now).setZone(APP_TIME_ZONE).hour
  if (hour < 12) return '早上好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export function todayLabel(now: Date): string {
  return DateTime.fromJSDate(now)
    .setZone(APP_TIME_ZONE)
    .setLocale('zh-CN')
    .toFormat('yyyy年M月d日 cccc')
}

export function formatLessonTimeRange(lesson: FeedLesson): string {
  const start = DateTime.fromJSDate(lesson.startAt).setZone(APP_TIME_ZONE)
  const end = DateTime.fromJSDate(lesson.endAt).setZone(APP_TIME_ZONE)
  return `${start.toFormat('HH:mm')} - ${end.toFormat('HH:mm')}`
}
