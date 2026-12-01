import type { ComponentProps } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/cn'

export function Anchor({ className, ...props }: ComponentProps<typeof Link>) {
  return <Link className={cn('text-ink no-underline', className)} {...props} />
}
