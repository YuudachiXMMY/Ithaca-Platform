import type { SubjectProgress } from '../home-data'

export function LearningPanel({ progress }: { progress: SubjectProgress[] }) {
  return (
    <section className="rounded-md border border-line bg-surface shadow-sm">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-sm font-bold text-ink">学习进度</h2>
        <p className="mt-1 text-xs text-ink-muted">数据来自已审核通过的进度报告</p>
      </div>
      {progress.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">暂无数据</p>
      ) : (
        <ul className="flex flex-col gap-4 px-5 py-5">
          {progress.map((item) => (
            <li key={item.key}>
              <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                <span className="truncate font-medium text-ink">
                  {item.label}
                  {item.studentName ? ` · ${item.studentName}` : ''}
                </span>
                <span>{Math.round(item.rate * 100)}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-pill bg-brand-50">
                <span
                  className="block h-full rounded-pill bg-brand"
                  style={{ width: `${Math.round(item.rate * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
