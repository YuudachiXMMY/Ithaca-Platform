import { buildPagination, clampPage, type PageQuery, type Pagination } from '@/lib/pagination'

export type StatusFilter = 'active' | 'archived' | 'all'

// 四个 tab 共用的筛选入参 —— page.tsx 从 searchParams 一次性解析好，往下传给当前激活的 tab
// (类型定义放这里而不是 page.tsx，好让四个 tab 文件都能直接 import，不必绕回 page.tsx)。
export type PeopleFilters = { q: string; status: StatusFilter; pageQuery: PageQuery }

// 子串、大小写不敏感匹配,调用方提供 text(row) 把任意行拍扁成一段可搜索文本(姓名+邮箱等)。
// 镜像 Figma RecordBrowser.useRecordBrowser 的同名入参,但这里在服务端跑,不持有客户端状态。
export function filterByQuery<T>(rows: readonly T[], query: string, text: (row: T) => string): T[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...rows]
  return rows.filter((row) => text(row).toLowerCase().includes(q))
}

// 四个 tab 对"归档"的底层字段不同(学生是 student.status,家长/教师/管理员是 user.banned),
// 调用方传入 isArchived(row) 做统一判定,这里只管三态筛选本身。
export function filterByActiveStatus<T>(
  rows: readonly T[],
  status: StatusFilter,
  isArchived: (row: T) => boolean,
): T[] {
  if (status === 'all') return [...rows]
  const wantArchived = status === 'archived'
  return rows.filter((row) => isArchived(row) === wantArchived)
}

// 翻页/导出都要把 tab + 当前的 q/status 带在 URL 上(否则翻页会把筛选条件弄丢)。
// active 是默认值，不写进 URL 保持地址干净(与 page.tsx 的 parseFilters 对称)。
export function peopleQuery(tab: string, filters: Pick<PeopleFilters, 'q' | 'status'>) {
  const query: Record<string, string> = { tab }
  if (filters.q.trim()) query.q = filters.q.trim()
  if (filters.status !== 'active') query.status = filters.status
  return query
}

// 筛选后的全量结果在内存里分页切片(租户体量小,不值得为此下推到 SQL LIMIT/OFFSET)。
// 复用 @/lib/pagination 的 clampPage/buildPagination,与站点控制台的分页语义保持一致——
// 页码越界夹到最后一页而不是返回空(避免"数据明明还在、界面却显示没了"的误导)。
export function paginateRows<T>(
  rows: readonly T[],
  pageQuery: PageQuery,
): { rows: T[]; pagination: Pagination } {
  const effective = clampPage(pageQuery, rows.length) ?? pageQuery
  const pagination = buildPagination(rows.length, effective.page, effective.limit)
  return { rows: rows.slice(effective.offset, effective.offset + effective.limit), pagination }
}
