import { Heading } from '@/components/ui/heading'
import { greetingPeriod, todayLabel } from '../home-view'

export function GreetingHeader({ now }: { now: Date }) {
  return (
    <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="font-mono text-xs font-semibold uppercase tracking-wide text-brand">
          今日课表
        </p>
        <Heading level={1} className="mt-2">
          {greetingPeriod(now)}
        </Heading>
      </div>
      <div className="mt-3 flex items-center rounded-sm border border-line bg-surface px-3 py-2 text-xs text-ink-muted">
        {todayLabel(now)}
      </div>
    </div>
  )
}
