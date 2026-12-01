import { createElement, type ComponentProps } from 'react'
import { cn } from '@/lib/cn'

type HeadingLevel = 1 | 2 | 3 | 4

const levelClassName: Record<HeadingLevel, string> = {
  1: 'font-display text-h1 font-extrabold text-ink',
  2: 'font-display text-h2 font-bold text-ink',
  3: 'font-display text-h3 font-bold text-ink',
  4: 'font-display text-base font-semibold text-ink',
}

export function Heading({
  level = 2,
  className,
  ...props
}: ComponentProps<'h1'> & { level?: HeadingLevel }) {
  return createElement(`h${level}`, { className: cn(levelClassName[level], className), ...props })
}
