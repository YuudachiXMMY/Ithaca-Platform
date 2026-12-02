'use client'

import { useState } from 'react'
import { updateReportNarrative, approveReport, type ReportResult } from './actions'
import type { ReportRow } from './data'
import InlineConfirm from '../_components/inline-confirm'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/field'
import { Badge } from '@/components/ui/badge'

// Extracted from report-panel.tsx so both the standalone /dashboard/reports page and the workspace
// 报告 tab render the same report card. Behaviour matches the original, with two deliberate changes:
// the approve gate is an in-DOM InlineConfirm instead of window.confirm (no non-fixme e2e drives
// approve), and an optional `readOnly` renders the narrative locked (assistant view: report:list but
// not report:update/approve).
export function ReportItem({
  report,
  studentName,
  onRun,
  pending,
  readOnly = false,
}: {
  report: ReportRow
  studentName: string
  onRun: (fn: () => Promise<ReportResult>) => void
  pending: boolean
  readOnly?: boolean
}) {
  const [text, setText] = useState(report.narrative ?? '')
  // B17: 叙述草稿本地态原本仅首次挂载取种子。父级以稳定 key（report.id）复用本组件跨 router.refresh()，
  // 同一报告的服务端叙述变化（并发编辑 / 本次保存后回填）不会重挂载 → 陈旧本地态静默覆盖新值。当服务端
  // narrative 变化时在渲染期重新同步（React 官方「随 prop 变化重置 state」写法，避免 effect 内同步
  // setState）。ReportRow 不暴露 updatedAt，narrative 本身即版本信号；身份由父级 key（report.id）锚定。
  const [prevNarrative, setPrevNarrative] = useState(report.narrative)
  if (report.narrative !== prevNarrative) {
    setPrevNarrative(report.narrative)
    setText(report.narrative ?? '')
  }
  const approved = report.status === 'approved'
  const locked = approved || readOnly
  const period =
    report.periodStart && report.periodEnd ? `${report.periodStart} ~ ${report.periodEnd}` : '—'

  return (
    <li
      id={`report-${report.id}`}
      className="border-line bg-surface flex flex-col gap-3 rounded-md border px-4 py-3 tabular-nums shadow-sm"
    >
      <div className="flex items-center justify-between">
        <div className="flex flex-col">
          <span className="text-sm font-medium">{report.title || `${studentName} 进度报告`}</span>
          <span className="text-ink-subtle text-xs">
            {studentName} · {period}
          </span>
        </div>
        <Badge tone={approved ? 'success' : 'warning'}>{approved ? '已定稿' : '草稿'}</Badge>
      </div>

      {locked ? (
        <p className="text-ink text-sm whitespace-pre-wrap">{report.narrative}</p>
      ) : (
        <Textarea
          // B17: 补可访问名称，含学生/报告标识，列表项之间可区分（WCAG 1.3.1/3.3.2/4.1.2）。
          aria-label={`${report.title || `${studentName} 进度报告`} 叙述`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
        />
      )}

      <div className="flex flex-wrap gap-2">
        {!locked && (
          <>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => onRun(() => updateReportNarrative({ id: report.id, narrative: text }))}
            >
              保存
            </Button>
            <InlineConfirm
              danger
              label="批准"
              confirmLabel="确认定稿"
              disabled={pending}
              onConfirm={() => onRun(() => approveReport(report.id))}
            />
          </>
        )}
        <a
          href={`/api/reports/${report.id}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
          className="border-line-strong text-ink-muted hover:bg-page rounded-md border px-3 py-1 text-sm"
        >
          下载 PDF
        </a>
      </div>
    </li>
  )
}
