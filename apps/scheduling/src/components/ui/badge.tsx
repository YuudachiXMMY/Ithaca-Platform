import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type BadgeTone = 'neutral' | 'success' | 'warning' | 'critical'

const toneClassName: Record<BadgeTone, string> = {
  neutral: 'bg-brand-50 text-brand',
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
        'inline-flex min-h-6 items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-semibold',
        toneClassName[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
