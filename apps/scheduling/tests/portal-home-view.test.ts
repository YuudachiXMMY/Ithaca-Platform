import { describe, it, expect } from 'vitest'
import {
  currentWeekDays,
  currentWeekWindow,
  filterByStudent,
  flattenLessons,
  formatLessonTimeRange,
  greetingPeriod,
  lessonsInWeek,
  lessonsOnDay,
  markDaysWithLessons,
  nextLesson,
} from '@/app/portal/home-view'
import type { PortalCard } from '@/app/portal/data'

// 固定 2026-01-15T13:30:00Z —— APP_TIME_ZONE(America/Toronto)下是 2026-01-15 08:30 EST,
// 周四,所在周一到周日是 2026-01-12 ~ 2026-01-18(与 tests/format-datetime.test.ts 用同一 DST 口径)。
const NOW = new Date('2026-01-15T13:30:00Z')

function lesson(id: string, startAtIso: string, endAtIso: string, location: string | null = null) {
  return {
    id,
    title: `课节-${id}`,
    startAt: new Date(startAtIso),
    endAt: new Date(endAtIso),
    location,
  }
}

const cards: PortalCard[] = [
  {
    studentId: 's1',
    studentName: '小明',
    lessons: [
      lesson('l1', '2026-01-15T15:00:00Z', '2026-01-15T16:00:00Z'), // 今天 10:00-11:00 EST,晚于 NOW
      lesson('l2', '2026-01-12T15:00:00Z', '2026-01-12T16:00:00Z'), // 本周一,早于 NOW
    ],
  },
  {
    studentId: 's2',
    studentName: '小红',
    lessons: [
      lesson('l3', '2026-01-20T15:00:00Z', '2026-01-20T16:00:00Z'), // 下周二,不在本周内
    ],
  },
]

describe('home-view 派生函数', () => {
  it('flattenLessons 按 startAt 升序排列并带上学生信息', () => {
    const flat = flattenLessons(cards)
    expect(flat.map((l) => l.id)).toEqual(['l2', 'l1', 'l3'])
    expect(flat[0]!.studentName).toBe('小明')
  })

  it('filterByStudent 为 null 时原样返回,指定 id 时只保留该学生的课节', () => {
    const flat = flattenLessons(cards)
    expect(filterByStudent(flat, null)).toHaveLength(3)
    expect(filterByStudent(flat, 's2').map((l) => l.id)).toEqual(['l3'])
  })

  it('nextLesson 取第一条 startAt >= now 的课节,没有则 null', () => {
    const flat = flattenLessons(cards)
    expect(nextLesson(flat, NOW)?.id).toBe('l1')
    expect(nextLesson([], NOW)).toBeNull()
  })

  it('currentWeekDays 从周一开始,仅 NOW 当天标 isToday', () => {
    const days = currentWeekDays(NOW)
    expect(days.map((d) => d.date)).toEqual([
      '2026-01-12',
      '2026-01-13',
      '2026-01-14',
      '2026-01-15',
      '2026-01-16',
      '2026-01-17',
      '2026-01-18',
    ])
    expect(days.filter((d) => d.isToday).map((d) => d.date)).toEqual(['2026-01-15'])
  })

  it('currentWeekWindow 返回 [本周一 00:00, 下周一 00:00) 的 UTC 边界(与 currentWeekDays 同一周)', () => {
    const { from, to } = currentWeekWindow(NOW)
    // 2026-01-12 00:00 EST(UTC-5,1 月无 DST) = 2026-01-12T05:00:00.000Z，下周一同理。
    expect(from.toISOString()).toBe('2026-01-12T05:00:00.000Z')
    expect(to.toISOString()).toBe('2026-01-19T05:00:00.000Z')
  })

  it('currentWeekWindow 在周日边界不会把当天算进下一周(off-by-one 回归)', () => {
    // 2026-01-18T13:30:00Z → APP_TIME_ZONE 下是 2026-01-18 08:30 EST，周日，仍属于本周(01-12~01-18)。
    const { from, to } = currentWeekWindow(new Date('2026-01-18T13:30:00Z'))
    expect(from.toISOString()).toBe('2026-01-12T05:00:00.000Z')
    expect(to.toISOString()).toBe('2026-01-19T05:00:00.000Z')
  })

  it('currentWeekWindow 在周一边界正确切到下一周(off-by-one 回归)', () => {
    // 2026-01-19T07:00:00Z → APP_TIME_ZONE 下是 2026-01-19 02:00 EST，周一，属于下一周(01-19~01-25)。
    const { from, to } = currentWeekWindow(new Date('2026-01-19T07:00:00Z'))
    expect(from.toISOString()).toBe('2026-01-19T05:00:00.000Z')
    expect(to.toISOString()).toBe('2026-01-26T05:00:00.000Z')
  })

  it('markDaysWithLessons 只给真的有课的日期打 hasLesson', () => {
    const flat = flattenLessons(cards)
    const days = markDaysWithLessons(currentWeekDays(NOW), filterByStudent(flat, null))
    const withLesson = days.filter((d) => d.hasLesson).map((d) => d.date)
    // l2 在 01-12,l1 在 01-15;l3 在 01-20,不在本周 7 天内。
    expect(withLesson.sort()).toEqual(['2026-01-12', '2026-01-15'])
  })

  it('lessonsOnDay 按 APP_TIME_ZONE 的日历日过滤', () => {
    const flat = flattenLessons(cards)
    expect(lessonsOnDay(flat, '2026-01-15').map((l) => l.id)).toEqual(['l1'])
    expect(lessonsOnDay(flat, '2026-01-16')).toEqual([])
  })

  it('lessonsInWeek 排除不在给定 7 天范围内的课节', () => {
    const flat = flattenLessons(cards)
    const days = currentWeekDays(NOW)
    expect(
      lessonsInWeek(flat, days)
        .map((l) => l.id)
        .sort(),
    ).toEqual(['l1', 'l2'])
  })

  it('greetingPeriod 按 APP_TIME_ZONE 本地小时分三段', () => {
    expect(greetingPeriod(new Date('2026-01-15T13:30:00Z'))).toBe('早上好') // 08:30 EST
    expect(greetingPeriod(new Date('2026-01-15T20:30:00Z'))).toBe('下午好') // 15:30 EST
    expect(greetingPeriod(new Date('2026-01-16T02:30:00Z'))).toBe('晚上好') // 21:30 EST(前一天)
  })

  it('formatLessonTimeRange 渲染 APP_TIME_ZONE 的 HH:mm - HH:mm', () => {
    expect(formatLessonTimeRange(lesson('l', '2026-01-15T15:00:00Z', '2026-01-15T16:00:00Z'))).toBe(
      '10:00 - 11:00',
    )
  })
})
