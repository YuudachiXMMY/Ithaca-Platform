import Link from 'next/link'
import { requireAuthContext } from '@/auth/context'
import { requirePagePermission, can } from '@/auth/authorize'
import { requireAdminCapabilityPage } from '@/auth/admin-capability-gate'
import { getReportsPageData } from './data'
import ReportPanel from './report-panel'
import { Heading } from '@/components/ui/heading'

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireAuthContext()
  requirePagePermission(ctx, { report: ['list'] })
  await requireAdminCapabilityPage(ctx, 'reports')
  // B16: list 权限不等于 update/approve 权限。仅 report:update 者可写；否则整个面板只读（助教等
  // 只有 report:list 的角色看到锁定的报告，编辑/批准 UI 不渲染）。平台管理员与 requirePermission 一致地放行。
  const canWrite = ctx.isPlatformAdmin || can(ctx.role, { report: ['update'] })
  const { reports, students } = await getReportsPageData(ctx)
  // Next 的 searchParams 在重复 query key(如 ?report=a&report=b)时给出 string[]——和
  // teach/[sectionId]/page.tsx 的 str() 同一防御思路：非字符串就当作没有，不把数组传给只接受
  // string 的 highlightReportId。
  const reportParam = (await searchParams).report
  const highlightReportId = typeof reportParam === 'string' ? reportParam : undefined

  return (
    <section className="flex flex-col gap-6">
      <Heading level={2}>进度报告</Heading>
      <Link
        href="/dashboard/teach"
        className="border-line bg-page text-ink-muted hover:bg-brand-50 flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm"
      >
        <span>可在「教务工作台」内按班级选择学生并生成报告（默认本月，可选自定义区间）。</span>
        <span className="text-ink shrink-0 font-medium">前往教务工作台 →</span>
      </Link>
      <ReportPanel
        students={students}
        reports={reports}
        readOnly={!canWrite}
        highlightReportId={highlightReportId}
      />
    </section>
  )
}
