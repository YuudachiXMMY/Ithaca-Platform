import { DateTime } from 'luxon'
import { APP_TIME_ZONE } from '@/lib/timezone'

// upcoming-lessons-card 和 attendance-todo-card 都要把存的 UTC 时刻换到挂钟时区后再拆成「日期」
// 「时间」两段分别排版，所以需要 DateTime 实例本身，不是 lib/format-datetime.ts 那种拼好的单一字符串。
export function toAppZone(d: Date): DateTime {
  return DateTime.fromJSDate(d, { zone: 'utc' }).setZone(APP_TIME_ZONE)
}
