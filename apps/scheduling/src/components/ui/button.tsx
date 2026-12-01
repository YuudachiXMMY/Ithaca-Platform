import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

type ButtonVariant = 'primary' | 'secondary' | 'text'

const baseClassName =
  'inline-flex items-center justify-center gap-2 rounded-md text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'

const variantClassName: Record<ButtonVariant, string> = {
  primary:
    'min-h-9 px-4 border border-brand bg-brand text-white hover:bg-brand-600 hover:border-brand-600',
  secondary: 'min-h-9 px-4 border border-brand bg-surface text-brand hover:bg-brand-50',
  text: 'text-brand underline underline-offset-4 hover:text-brand-600',
}

export function Button({
  variant = 'primary',
  className,
  ...props
}: ComponentProps<'button'> & { variant?: ButtonVariant }) {
  return (
    <button
      type="button"
      className={cn(baseClassName, variantClassName[variant], className)}
      {...props}
    />
  )
}
