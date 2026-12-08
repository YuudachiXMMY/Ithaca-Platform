'use client'

import { useRouter } from 'next/navigation'
import { Input, Select } from '@/components/ui/field'
import { Button } from '@/components/ui/button'
import type { StatusFilter } from './people-list'

// 搜索框 + 状态筛选,四个 tab 共用。提交即整页导航到新的 searchParams —— 跟
// @/components/ui/pagination-nav 同一套哲学(翻页/筛选都是换 URL,不是客户端持有列表状态),
// 筛选条件因此也天然参与浏览器前进/后退与书签。
export function PeopleFilterBar({
  tab,
  q,
  status,
}: {
  tab: string
  q: string
  status: StatusFilter
}) {
  const router = useRouter()

  function navigate(nextQ: string, nextStatus: StatusFilter) {
    const params = new URLSearchParams({ tab })
    if (nextQ.trim()) params.set('q', nextQ.trim())
    if (nextStatus !== 'active') params.set('status', nextStatus)
    router.push(`/dashboard/users?${params.toString()}`)
  }

  return (
    <form
      className="flex flex-wrap items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        const nextQ = String(new FormData(e.currentTarget).get('q') ?? '')
        navigate(nextQ, status)
      }}
    >
      <Input
        type="search"
        name="q"
        key={q}
        defaultValue={q}
        aria-label="搜索人员"
        placeholder="搜索姓名或邮箱…"
        className="min-w-48 flex-1"
      />
      <Select
        aria-label="筛选状态"
        value={status}
        onChange={(e) => navigate(q, e.target.value as StatusFilter)}
      >
        <option value="active">在用</option>
        <option value="archived">已归档</option>
        <option value="all">全部</option>
      </Select>
      <Button type="submit" variant="secondary">
        搜索
      </Button>
    </form>
  )
}
