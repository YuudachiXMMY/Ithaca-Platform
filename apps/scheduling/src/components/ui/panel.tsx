import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-md border border-line bg-surface shadow-sm', className)}>
      {children}
    </section>
  )
}
