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
          className="border-line bg-surface rounded-md border px-4 py-4 shadow-sm"
        >
          <p className="text-ink-muted text-xs">{stat.label}</p>
          <p className="font-display text-ink mt-1 text-3xl font-semibold">{stat.value}</p>
        </div>
      ))}
    </div>
  )
}
