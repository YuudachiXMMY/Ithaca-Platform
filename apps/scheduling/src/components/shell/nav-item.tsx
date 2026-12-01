'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

// icon 是已经渲染好的 ReactNode(由 server component NavSection 渲染后传入),不是 lucide 的组件
// 引用——函数不能作为 prop 从 Server Component 跨边界传给 Client Component(RSC 序列化限制),
// 只有已渲染的元素树可以。
export function NavItem({
  href,
  label,
  icon,
  activeMatch = 'exact',
  count,
  muted,
}: {
  href: string
  label: string
  icon: ReactNode
  activeMatch?: 'exact' | 'prefix'
  count?: number
  muted?: boolean
}) {
  const pathname = usePathname()
  const active = activeMatch === 'prefix' ? pathname.startsWith(href) : pathname === href

  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      // 显式 aria-label:label 的可见文字在 768-1023px(图标栏)被 CSS 隐藏,若不显式指定,
      // 图标栏下这个链接会因为没有可见文本 + 图标 aria-hidden 而变成无障碍名称为空。
      // aria-label 会整体覆盖子节点对无障碍名称的贡献,所以未读数要并入这一个字符串里。
      aria-label={typeof count === 'number' && count > 0 ? `${label}（${count} 条未读）` : label}
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition lg:justify-start',
        'justify-center md:px-2 lg:px-3',
        active
          ? 'bg-brand-50 text-brand'
          : muted
            ? 'text-ink-subtle hover:bg-brand-50 hover:text-ink'
            : 'text-ink-muted hover:bg-brand-50 hover:text-ink',
      )}
    >
      {icon}
      <span className="hidden flex-1 truncate lg:inline">{label}</span>
      {typeof count === 'number' && count > 0 && (
        <span
          aria-hidden
          className="hidden rounded-pill bg-critical/10 px-1.5 text-xs font-semibold text-critical lg:inline"
        >
          {count}
        </span>
      )}
    </Link>
  )
}
