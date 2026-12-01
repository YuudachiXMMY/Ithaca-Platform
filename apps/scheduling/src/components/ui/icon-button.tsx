import type { ComponentProps, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'

export function IconButton({
  icon: Icon,
  label,
  badge,
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'aria-label' | 'children'> & {
  icon: LucideIcon
  label: string
  badge?: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        'text-ink-muted hover:bg-brand-50 relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition',
        className,
      )}
      {...props}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {badge}
    </button>
  )
}
