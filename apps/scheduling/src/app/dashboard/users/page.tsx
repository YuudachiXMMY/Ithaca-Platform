import type { ReactNode } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireAuthContext } from '@/auth/context'
import { can } from '@/auth/authorize'
import { parsePagination } from '@/lib/pagination'
import { getPeopleTabCounts } from './data'
import type { PeopleFilters } from './people-list'
import StudentsTab from './students-tab'
import ParentsTab from './parents-tab'
import TeachersTab from './teachers-tab'
import AdminsTab from './admins-tab'
import { Heading } from '@/components/ui/heading'

function TabLink({
  href,
  active,
  count,
  children,
}: {
  href: string
  active: boolean
  count: number
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={
        active
          ? 'bg-brand flex items-center gap-1.5 rounded-full px-3 py-1 text-white'
          : 'text-ink-muted hover:bg-brand-50 flex items-center gap-1.5 rounded-full px-3 py-1'
      }
    >
      {children}
      <span
        className={
          active
            ? 'rounded-full bg-white/20 px-1.5 text-xs'
            : 'bg-brand-50 text-brand rounded-full px-1.5 text-xs'
        }
      >
        {count}
      </span>
    </Link>
  )
}

const TABS = ['students', 'parents', 'teachers', 'admins'] as const
type Tab = (typeof TABS)[number]

// searchParams → PeopleFilters(类型定义在 ./people-list，四个 tab 都从那里 import)。
// pageQuery 复用 @/lib/pagination 的 NaN-safe 解析(与站点控制台同一套，不重新发明)。
function parseFilters(raw: Record<string, string | string[] | undefined>): PeopleFilters {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const rawStatus = first(raw.status)
  return {
    q: first(raw.q) ?? '',
    status: rawStatus === 'archived' || rawStatus === 'all' ? rawStatus : 'active',
    pageQuery: parsePagination(raw),
  }
}

// 用户管理 — four tabs (学生 / 家长 / 教师 / 管理员) under one page. The whole page is now owner/admin/super
// admin only: teacher/assistant are redirected out (decision 1 — they no longer get a global roster). The
// 管理员 tab shows admins to any manager but only lets a super admin write (gated inside AdminsTab). Every
// tab re-checks its own permission (defence in depth); this page gate is the UX-level fast bounce.
export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireAuthContext()
  // Manager gate: an org manager (owner/admin via member:create) OR the platform super admin. teacher /
  // assistant hold no member:create and are not platform admins → bounced to /dashboard.
  if (!(can(ctx.role, { member: ['create'] }) || ctx.isPlatformAdmin)) redirect('/dashboard')

  const raw = await searchParams // Next 16: searchParams is a Promise — must await
  const rawTab = Array.isArray(raw.tab) ? raw.tab[0] : raw.tab
  const tab: Tab = (TABS as readonly string[]).includes(rawTab ?? '') ? (rawTab as Tab) : 'students'
  const filters = parseFilters(raw)
  const counts = await getPeopleTabCounts(ctx)

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-4">
        <Heading level={2}>用户管理</Heading>
        <nav className="flex gap-1 text-sm">
          <TabLink
            href="/dashboard/users?tab=students"
            active={tab === 'students'}
            count={counts.students}
          >
            学生
          </TabLink>
          <TabLink
            href="/dashboard/users?tab=parents"
            active={tab === 'parents'}
            count={counts.parents}
          >
            家长
          </TabLink>
          <TabLink
            href="/dashboard/users?tab=teachers"
            active={tab === 'teachers'}
            count={counts.teachers}
          >
            教师
          </TabLink>
          <TabLink
            href="/dashboard/users?tab=admins"
            active={tab === 'admins'}
            count={counts.admins}
          >
            管理员
          </TabLink>
        </nav>
      </div>
      {tab === 'students' && <StudentsTab filters={filters} />}
      {tab === 'parents' && <ParentsTab filters={filters} />}
      {tab === 'teachers' && <TeachersTab filters={filters} />}
      {tab === 'admins' && <AdminsTab filters={filters} />}
    </section>
  )
}
