import type { ReactNode } from 'react'
import { Sidebar } from './sidebar'
import { Topbar } from './topbar'
import { MobileNav, type MobileNavItem } from './mobile-nav'
import type { NavSection } from './nav-types'

export function AppShell({
  nav,
  title,
  accountSlot,
  actionsSlot,
  children,
}: {
  nav: NavSection[]
  title: string
  accountSlot?: ReactNode
  actionsSlot?: ReactNode
  children: ReactNode
}) {
  // 在这里(server component)把图标渲染成 ReactNode 再交给 MobileNav(client component)——
  // 函数引用不能作为 prop 跨 Server→Client 边界传递。
  const mobileItems: MobileNavItem[] = nav.flatMap((section) =>
    section.items.map((item) => ({
      href: item.href,
      label: item.label,
      icon: <item.icon className="h-4 w-4" aria-hidden="true" />,
      activeMatch: item.activeMatch,
      count: item.count,
    })),
  )

  return (
    <div className="min-h-dvh">
      <Sidebar nav={nav} bottomSlot={accountSlot} />
      <div className="min-h-dvh md:ml-[var(--sidebar-width)]">
        <Topbar title={title} actionsSlot={actionsSlot} />
        {/* pb-24 给移动端固定底部 tab bar 留出空间;md 以上 tab bar 隐藏,恢复正常内距。 */}
        <main className="mx-auto max-w-[1516px] px-5 pt-8 pb-24 md:px-9 md:pb-10">{children}</main>
      </div>
      <MobileNav items={mobileItems} />
    </div>
  )
}
