import { listSubscribersCore } from '@/lib/site/admin-core'
import { requireSiteAdmin } from '@/lib/site/authz'
import { subscriberStatusLabel } from '@/lib/site/labels'
import { parsePagination } from '@/lib/site/pagination'
import { formatDateTime } from '@/lib/format-datetime'
import { exportSubscribers } from '../actions'
import PaginationNav from '../pagination-nav'
import ExportButton from '../export-button'
import DeleteSubscriberButton from './delete-subscriber-button'
import { Heading } from '@/components/ui/heading'
import { Badge } from '@/components/ui/badge'

// 订阅者。列表 + 删除 + CSV 导出 —— 与官网原版功能对等。
//
// status 是 'active' | 'unsubscribed':退订的人**留在表里**而不是被删掉，这样"此人已明确
// 退订"是一条可查的事实，而不是"查不到就当没订过"。群发只发给 active。

export default async function SiteSubscribersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireSiteAdmin()
  const { subscribers, pagination } = await listSubscribersCore(
    ctx,
    parsePagination(await searchParams),
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level={4} className="tabular-nums">
          订阅者（{pagination.total}）
        </Heading>
        {/* 列映射在 action 里(服务端)——普通函数不能跨 Server→Client 边界。 */}
        <ExportButton fetchRows={exportSubscribers} />
      </div>

      <div className="border-line overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-page text-ink-muted text-left text-xs">
            <tr>
              <th className="px-4 py-2 font-medium">邮箱</th>
              <th className="px-4 py-2 font-medium">姓名</th>
              <th className="px-4 py-2 font-medium">状态</th>
              <th className="px-4 py-2 font-medium">订阅时间</th>
              <th className="px-4 py-2 font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {subscribers.length === 0 && (
              <tr>
                <td colSpan={5} className="text-ink-subtle px-4 py-8 text-center">
                  暂无订阅者
                </td>
              </tr>
            )}
            {subscribers.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2 whitespace-nowrap">{s.email}</td>
                <td className="px-4 py-2 whitespace-nowrap">{s.name ?? '—'}</td>
                <td className="px-4 py-2 whitespace-nowrap">
                  <Badge tone={s.status === 'active' ? 'success' : 'neutral'}>
                    {subscriberStatusLabel(s.status)}
                  </Badge>
                </td>
                <td className="px-4 py-2 whitespace-nowrap tabular-nums">
                  {formatDateTime(s.subscribedAt)}
                </td>
                <td className="px-4 py-2 whitespace-nowrap">
                  <DeleteSubscriberButton id={s.id} email={s.email} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PaginationNav basePath="/dashboard/site/subscribers" pagination={pagination} />
    </div>
  )
}
