import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn('border-line bg-surface rounded-md border shadow-sm', className)}>
      {children}
    </section>
  )
}
