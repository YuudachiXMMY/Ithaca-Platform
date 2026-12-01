import { Heading } from '@/components/ui/heading'
import { greetingPeriod, todayLabel } from '../home-view'

export function GreetingHeader({ now }: { now: Date }) {
  return (
    <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-brand font-mono text-xs font-semibold tracking-wide uppercase">
          今日课表
        </p>
        <Heading level={1} className="mt-2">
          {greetingPeriod(now)}
        </Heading>
      </div>
      <div className="border-line bg-surface text-ink-muted mt-3 flex items-center rounded-sm border px-3 py-2 text-xs">
        {todayLabel(now)}
      </div>
    </div>
  )
}
