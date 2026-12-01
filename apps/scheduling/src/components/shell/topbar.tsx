import type { ReactNode } from 'react'

export function Topbar({ title, actionsSlot }: { title: string; actionsSlot?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex h-[77px] items-center justify-between gap-5 border-b border-line bg-brand-50 px-5 md:px-9">
      <p className="truncate text-sm font-medium text-ink">{title}</p>
      {actionsSlot && <div className="flex items-center gap-2">{actionsSlot}</div>}
    </header>
  )
}
