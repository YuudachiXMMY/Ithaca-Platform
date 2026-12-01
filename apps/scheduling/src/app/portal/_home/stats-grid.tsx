export interface StatItem {
  label: string
  value: string
}

export function StatsGrid({ stats }: { stats: StatItem[] }) {
  return (
    <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="rounded-md border border-line bg-surface px-4 py-4 shadow-sm"
        >
          <p className="text-xs text-ink-muted">{stat.label}</p>
          <p className="mt-1 font-display text-3xl font-semibold text-ink">{stat.value}</p>
        </div>
      ))}
    </div>
  )
}
