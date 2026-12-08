import { describe, it, expect } from 'vitest'
import {
  filterByQuery,
  paginateRows,
  filterByActiveStatus,
  peopleQuery,
} from '@/app/dashboard/users/people-list'

// /dashboard/users 人员目录的纯逻辑:搜索子串匹配、状态筛选(active/archived/all)、分页切片。
// 服务端渲染(链接式分页,见 @/lib/pagination 的设计取舍)用的就是这三个函数 —— 这里锁住它们
// 各自的边界条件，Server Component 本身留给 e2e 覆盖交互。

describe('filterByQuery', () => {
  const rows = [
    { name: '张三', email: 'zhangsan@x.com' },
    { name: '李四', email: 'lisi@x.com' },
  ]
  const text = (r: (typeof rows)[number]) => `${r.name} ${r.email}`

  it('空查询时原样返回', () => {
    expect(filterByQuery(rows, '', text)).toEqual(rows)
    expect(filterByQuery(rows, '   ', text)).toEqual(rows)
  })

  it('按子串大小写不敏感匹配', () => {
    expect(filterByQuery(rows, 'ZHANGSAN', text)).toEqual([rows[0]])
    expect(filterByQuery(rows, 'x.com', text)).toEqual(rows)
  })

  it('无匹配返回空数组', () => {
    expect(filterByQuery(rows, 'nobody', text)).toEqual([])
  })
})

describe('filterByActiveStatus', () => {
  const rows = [
    { id: 'a', archived: false },
    { id: 'b', archived: true },
  ]
  const isArchived = (r: (typeof rows)[number]) => r.archived

  it("status='active' 只保留未归档", () => {
    expect(filterByActiveStatus(rows, 'active', isArchived).map((r) => r.id)).toEqual(['a'])
  })

  it("status='archived' 只保留已归档", () => {
    expect(filterByActiveStatus(rows, 'archived', isArchived).map((r) => r.id)).toEqual(['b'])
  })

  it("status='all' 全部保留", () => {
    expect(filterByActiveStatus(rows, 'all', isArchived).map((r) => r.id)).toEqual(['a', 'b'])
  })
})

describe('peopleQuery', () => {
  it('默认 status=active 时不写进 URL', () => {
    expect(peopleQuery('parents', { q: '', status: 'active' })).toEqual({ tab: 'parents' })
  })

  it('非默认 status 与非空 q 都保留，且 q 会被裁掉首尾空白', () => {
    expect(peopleQuery('teachers', { q: '  张三 ', status: 'archived' })).toEqual({
      tab: 'teachers',
      q: '张三',
      status: 'archived',
    })
  })
})

describe('paginateRows', () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: i }))

  it('第一页按 limit 切片，并给出正确的分页信封', () => {
    const { rows: page1, pagination } = paginateRows(rows, { page: 1, limit: 10, offset: 0 })
    expect(page1).toHaveLength(10)
    expect(page1[0]!.id).toBe(0)
    expect(pagination).toEqual({ total: 25, page: 1, limit: 10, totalPages: 3 })
  })

  it('超出范围的页码被夹到最后一页，而不是返回空', () => {
    const { rows: page, pagination } = paginateRows(rows, { page: 99, limit: 10, offset: 980 })
    expect(pagination.page).toBe(3)
    expect(page).toHaveLength(5)
    expect(page[0]!.id).toBe(20)
  })

  it('空列表停在第 1 页，不报错', () => {
    const { rows: page, pagination } = paginateRows([], { page: 1, limit: 10, offset: 0 })
    expect(page).toEqual([])
    expect(pagination).toEqual({ total: 0, page: 1, limit: 10, totalPages: 0 })
  })
})
