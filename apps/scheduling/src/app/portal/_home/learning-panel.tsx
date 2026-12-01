import type { SubjectProgress } from '../home-data'

export function LearningPanel({ progress }: { progress: SubjectProgress[] }) {
  return (
    <section className="border-line bg-surface rounded-md border shadow-sm">
      <div className="border-line border-b px-5 py-4">
        <h2 className="text-ink text-sm font-bold">学习进度</h2>
        <p className="text-ink-muted mt-1 text-xs">数据来自已审核通过的进度报告</p>
      </div>
      {progress.length === 0 ? (
        <p className="text-ink-muted px-5 py-8 text-center text-sm">暂无数据</p>
      ) : (
        <ul className="flex flex-col gap-4 px-5 py-5">
          {progress.map((item) => (
            <li key={item.key}>
              <div className="text-ink-muted flex items-center justify-between gap-2 text-xs">
                <span className="text-ink truncate font-medium">
                  {item.label}
                  {item.studentName ? ` · ${item.studentName}` : ''}
                </span>
                <span>{Math.round(item.rate * 100)}%</span>
              </div>
              <div className="rounded-pill bg-brand-50 mt-2 h-1.5 overflow-hidden">
                <span
                  className="rounded-pill bg-brand block h-full"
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
