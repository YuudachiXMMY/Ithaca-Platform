import Link from 'next/link'
import type { Pagination } from '@/lib/pagination'

// 分页条。刻意**不是** Client Component:翻页就是换 URL，用 <Link> 让服务端重新渲染即可,
// 没有任何需要客户端状态的东西。官网原版把整个列表页做成客户端组件 + fetch 轮次,
// 于是必须自己处理"后发先至"(它为此写了一个 staleness token 的 loader)——换成链接式分页,
// 这个竞态在架构上就不存在了。原属 /dashboard/site,现与 /dashboard/users 共用，提升为通用
// UI 组件。`query` 是翻页时要保留的其它 searchParams(/dashboard/users 的 tab/q/status)；
// 站点控制台的两个调用方没有这类参数，留空即可，行为不变。
export default function PaginationNav({
  basePath,
  pagination,
  query = {},
}: {
  basePath: string
  pagination: Pagination
  query?: Record<string, string>
}) {
  const { page, totalPages, total, limit } = pagination
  if (total === 0) return null

  const prev = page > 1 ? page - 1 : null
  const next = page < totalPages ? page + 1 : null
  const from = (page - 1) * limit + 1
  const to = Math.min(page * limit, total)

  const hrefForPage = (p: number) => {
    const params = new URLSearchParams(query)
    params.set('page', String(p))
    return `${basePath}?${params.toString()}`
  }

  const cls = 'rounded-lg border border-line-strong px-3 py-1 text-sm hover:bg-brand-50'
  const disabled = 'rounded-lg border border-line px-3 py-1 text-sm text-ink-subtle'

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-ink-muted text-xs tabular-nums">
        第 {from}–{to} 条，共 {total} 条
      </p>
      <div className="flex items-center gap-2">
        {prev ? (
          <Link href={hrefForPage(prev)} className={cls}>
            上一页
          </Link>
        ) : (
          <span className={disabled}>上一页</span>
        )}
        <span className="text-ink-muted text-xs tabular-nums">
          {page} / {totalPages}
        </span>
        {next ? (
          <Link href={hrefForPage(next)} className={cls}>
            下一页
          </Link>
        ) : (
          <span className={disabled}>下一页</span>
        )}
      </div>
    </div>
  )
}
