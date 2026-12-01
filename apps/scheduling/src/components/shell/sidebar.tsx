import type { ReactNode } from 'react'
import { NavSection } from './nav-section'
import type { NavSection as NavSectionData } from './nav-types'

export function Sidebar({
  nav,
  bottomSlot,
}: {
  nav: NavSectionData[]
  bottomSlot?: ReactNode
}) {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar-width)] flex-col border-r border-line bg-surface py-6 md:flex">
      <div className="flex items-center justify-center px-2 lg:justify-start lg:px-5">
        <span className="font-display text-xl font-extrabold text-brand-secondary">
          <span className="hidden lg:inline">Ithaca</span>
          <span className="lg:hidden">I</span>
        </span>
      </div>

      {/* workspace-switcher 占位:纯视觉,不可点击 —— 真实系统一个账号只绑一个租户,
          没有"同账号切换工作区"这个业务场景。 */}
      <div className="mx-2 mt-8 hidden min-h-16 items-center gap-2 rounded-md border border-line bg-brand-50 px-3 py-3 text-sm text-ink-muted lg:mx-5 lg:flex">
        <span className="font-semibold text-ink">当前工作区</span>
      </div>

      <nav className="mt-6 flex flex-1 flex-col gap-6 overflow-y-auto px-2 lg:px-3">
        {nav.map((section, index) => (
          <NavSection key={section.label ?? index} {...section} />
        ))}
      </nav>

      {bottomSlot}
    </aside>
  )
}
