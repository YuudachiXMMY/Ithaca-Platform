import type { ReactNode } from 'react'

export function Topbar({ title, actionsSlot }: { title: string; actionsSlot?: ReactNode }) {
  return (
    <header className="border-line bg-brand-50 sticky top-0 z-30 flex h-[77px] items-center justify-between gap-5 border-b px-5 md:px-9">
      <p className="text-ink truncate text-sm font-medium">{title}</p>
      {actionsSlot && <div className="flex items-center gap-2">{actionsSlot}</div>}
    </header>
  )
}
