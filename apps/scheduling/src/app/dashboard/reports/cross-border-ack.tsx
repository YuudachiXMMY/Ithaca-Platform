'use client'

import { Button } from '@/components/ui/button'

// H3: one-time cross-border AI processing notice shown before the first report draft in an org that
// has not yet acknowledged. Presentational only — the parent panel wires the acknowledge action and
// re-runs the draft on confirm, so both the reports page and the section workspace share one notice.
export function CrossBorderAckNotice({
  onConfirm,
  pending,
}: {
  onConfirm: () => void
  pending: boolean
}) {
  // A2 (orch-review MEDIUM): this is an inline, non-modal notice rendered inside the draft form — it has
  // no focus trap and no dialog semantics, so role="alertdialog" over-promised modal behavior to assistive
  // tech. role="alert" matches what it actually is: a live status region announced on mount.
  return (
    <div
      role="alert"
      aria-label="跨境 AI 处理告知"
      className="border-warning/30 bg-warning/10 text-warning flex flex-col gap-2 rounded-md border p-4 text-sm"
    >
      <p className="font-medium">首次使用 AI 起草报告</p>
      <p>
        生成报告草稿会将该学生的课程数据（出勤、成绩、已开放的课堂笔记）发送至境外 AI
        服务处理，用于起草叙述文字。学生姓名在发送前已脱敏；出勤率与成绩等数字始终由本系统在本地渲染，
        AI 不参与计算。请确认您（代表本机构）知悉此跨境处理后再继续。
      </p>
      <div>
        <Button onClick={onConfirm} disabled={pending}>
          {pending ? '处理中…' : '确认知悉并继续'}
        </Button>
      </div>
    </div>
  )
}
