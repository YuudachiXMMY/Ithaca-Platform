'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface MobileNavItem {
  href: string
  label: string
  icon: ReactNode
  activeMatch?: 'exact' | 'prefix'
  count?: number
}

// 地基阶段的移动端导航:静态展开的底部 tab bar,横向滚动,不做滑入抽屉动画(留给后续迭代)。
// items 的 icon 必须是已渲染好的 ReactNode(由 AppShell 在服务端渲染后传入)——函数引用不能
// 作为 prop 从 Server Component 跨边界传给这个 Client Component。
export function MobileNav({ items }: { items: MobileNavItem[] }) {
  const pathname = usePathname()

  if (items.length === 0) return null

  return (
    <nav className="border-line bg-surface fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t md:hidden">
      {items.map(({ href, label, icon, activeMatch = 'exact', count }) => {
        const active = activeMatch === 'prefix' ? pathname.startsWith(href) : pathname === href
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            aria-label={
              typeof count === 'number' && count > 0 ? `${label}（${count} 条未读）` : label
            }
            className={cn(
              'relative flex min-h-14 min-w-[72px] flex-col items-center justify-center gap-1 px-2 text-xs font-medium',
              active ? 'text-brand' : 'text-ink-muted',
            )}
          >
            {icon}
            <span className="truncate">{label}</span>
            {typeof count === 'number' && count > 0 && (
              <span
                aria-hidden
                className="bg-critical absolute top-2 right-3 h-1.5 w-1.5 rounded-full"
              />
            )}
          </Link>
        )
      })}
    </nav>
  )
}
