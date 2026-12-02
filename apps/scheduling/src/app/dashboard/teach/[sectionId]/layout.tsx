import type { ReactNode } from 'react'
import Link from 'next/link'
import { requireAuthContext } from '@/auth/context'
import { can } from '@/auth/authorize'
import { getSectionHeader, getSectionPendingRescheduleCount } from './data'
import TabBar from './tab-bar'

// Per-section header + tab bar. getSectionHeader() → notFound() for a stale/cross-tenant id; a real
// failure here bubbles to teach/error.tsx (rail preserved). This layout mounts per [sectionId], so a
// section switch shows [sectionId]/loading.tsx over the main pane while the header/tabs re-fetch.
export default async function SectionLayout({
  params,
  children,
}: {
  params: Promise<{ sectionId: string }>
  children: ReactNode
}) {
  const { sectionId } = await params
  const ctx = await requireAuthContext()
  // PERF6: the two loaders are independent (both take only ctx+sectionId) — run them in parallel.
  const [{ section, course }, pendingReschedules] = await Promise.all([
    getSectionHeader(ctx, sectionId),
    getSectionPendingRescheduleCount(ctx, sectionId),
  ])
  // Contextual signal only; the queue lives at /dashboard/reschedule. Reviewers (approve perm) see it
  // as an actionable link, read-only roles as plain text.
  const canReview = can(ctx.role, { rescheduleRequest: ['approve'] })

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-lg font-semibold">{course.title}</h2>
          <p className="text-ink-muted text-sm tabular-nums">
            {section.name ?? '（未命名班级）'} · 容量 {section.capacity} 人
          </p>
        </div>
        {pendingReschedules > 0 &&
          (canReview ? (
            <Link
              href="/dashboard/reschedule"
              className="border-warning/30 bg-warning/10 text-warning hover:bg-warning/20 shrink-0 rounded-full border px-3 py-1 text-xs tabular-nums"
            >
              {pendingReschedules} 条待处理改期 →
            </Link>
          ) : (
            <span className="border-warning/20 bg-warning/10 text-warning shrink-0 rounded-full border px-3 py-1 text-xs tabular-nums">
              {pendingReschedules} 条待处理改期
            </span>
          ))}
      </header>
      <TabBar sectionId={sectionId} />
      {children}
    </section>
  )
}
