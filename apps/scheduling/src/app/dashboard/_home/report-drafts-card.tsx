import Link from 'next/link'
import { formatDateTime } from '@/lib/format-datetime'
import type { ReportDraftItem } from '../home-data'

export function ReportDraftsCard({ items }: { items: ReportDraftItem[] }) {
  return (
    <section className="border-line bg-surface rounded-md border shadow-sm">
      <div className="border-line flex items-center justify-between gap-3 border-b px-5 py-4">
        <h2 className="text-ink text-sm font-bold">报告草稿</h2>
      </div>
      {items.length === 0 ? (
        <p className="text-ink-muted px-5 py-8 text-center text-sm">暂无待续写的报告草稿</p>
      ) : (
        <ul className="divide-line divide-y">
          {items.map((it) => (
            <li key={it.reportId}>
              {/* 报告按在读名单归属，不按 sectionId（可能为 null）——统一跳去全租户的报告页，
                  用 ?report= 定位并高亮这一条，而不是假定它一定挂在某个 teach/[sectionId] 下。 */}
              <Link
                href={`/dashboard/reports?report=${it.reportId}`}
                className="hover:bg-brand-50 flex items-center gap-3 px-5 py-4 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-ink truncate font-semibold">
                    {it.title || `${it.studentName} 进度报告`}
                  </p>
                  <p className="text-ink-muted truncate text-xs tabular-nums">
                    {it.studentName} · 编辑于 {formatDateTime(it.updatedAt)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
