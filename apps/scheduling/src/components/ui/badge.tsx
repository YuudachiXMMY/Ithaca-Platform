import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'critical'

const toneClassName: Record<BadgeTone, string> = {
  neutral: 'bg-brand-50 text-brand',
  // 实心 brand 底色，用于"正在进行中"这类需要和 neutral 的浅色区分开的状态——
  // neutral 的 bg-brand-50/text-brand 太淡，和真正没开始的状态肉眼区分不出来。
  info: 'bg-brand text-white',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  critical: 'bg-critical/10 text-critical',
}

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        'rounded-pill inline-flex min-h-6 items-center gap-1 px-2.5 py-1 text-xs font-semibold',
        toneClassName[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
