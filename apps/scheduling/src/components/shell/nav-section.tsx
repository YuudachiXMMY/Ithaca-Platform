import { NavItem } from './nav-item'
import type { NavSection as NavSectionData } from './nav-types'

export function NavSection({ label, items }: NavSectionData) {
  if (items.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <p className="mb-1 hidden px-3 text-xs font-semibold uppercase tracking-wide text-ink-subtle lg:block">
          {label}
        </p>
      )}
      {items.map((item) => {
        const Icon = item.icon
        return (
          <NavItem
            key={item.href}
            href={item.href}
            label={item.label}
            // 在 server component 里把图标渲染成 ReactNode 再传给 client component NavItem——
            // 直接传函数引用会被 RSC 当作不可序列化的值拒绝。
            icon={<Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
            activeMatch={item.activeMatch}
            count={item.count}
            muted={item.muted}
          />
        )
      })}
    </div>
  )
}
