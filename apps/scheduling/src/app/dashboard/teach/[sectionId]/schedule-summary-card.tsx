import { Panel } from '@/components/ui/panel'
import type { LessonStats, ScheduleSummary } from '@/lib/schedule-summary'

// Presentational summary for the 排课 tab. Pure display — all numbers are pre-computed server-side in
// getSectionScheduleSummary (no Date.now() here), so this stays a server component with no client state.

function LessonTile({ label, stats }: { label: string; stats: LessonStats }) {
  return (
    <Panel className="px-3 py-2">
      <div className="text-ink-muted text-xs">{label}</div>
      <div className="text-ink mt-1 text-sm">
        <span className="text-lg font-semibold">{stats.count}</span>
        <span className="text-ink-muted ml-0.5">节</span>
        <span className="text-ink-subtle mx-1.5">·</span>
        <span className="text-lg font-semibold">{stats.hours}</span>
        <span className="text-ink-muted ml-0.5">小时</span>
      </div>
    </Panel>
  )
}

function SpanTile({ label, weeks, months }: { label: string; weeks: number; months: number }) {
  return (
    <Panel className="px-3 py-2">
      <div className="text-ink-muted text-xs">{label}</div>
      <div className="text-ink mt-1 text-sm">
        <span className="text-lg font-semibold">{weeks}</span>
        <span className="text-ink-muted ml-0.5">周</span>
        <span className="text-ink-subtle mx-1.5">·</span>
        <span className="text-lg font-semibold">{months}</span>
        <span className="text-ink-muted ml-0.5">个月</span>
      </div>
    </Panel>
  )
}

export default function ScheduleSummaryCard({ summary }: { summary: ScheduleSummary }) {
  const { totalScheduled, totalTaught, monthScheduled, monthTaught, semester } = summary
  return (
    <section aria-label="排课汇总" className="border-line bg-page mb-4 rounded-xl border p-3">
      <h2 className="text-ink mb-2 text-sm font-medium">排课汇总</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <LessonTile label="总共安排" stats={totalScheduled} />
        <LessonTile label="总共已上" stats={totalTaught} />
        <LessonTile label="本月安排" stats={monthScheduled} />
        <LessonTile label="本月已上" stats={monthTaught} />
        {semester ? (
          <>
            <SpanTile label="学期跨度" weeks={semester.totalWeeks} months={semester.totalMonths} />
            <SpanTile
              label="距学期结束"
              weeks={semester.remainingWeeks}
              months={semester.remainingMonths}
            />
          </>
        ) : (
          <div className="border-line text-ink-subtle bg-surface col-span-2 flex items-center rounded-lg border border-dashed px-3 py-2 text-xs sm:col-span-1 lg:col-span-2">
            未设置学期起止日期
          </div>
        )}
      </div>
    </section>
  )
}
