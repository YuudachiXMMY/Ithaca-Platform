'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

// Tabs are navigation (they change ?tab= and re-render an RSC subtree), so they're modelled as links
// with aria-current — not a role="tablist" whose panels aren't all in the DOM (only the active panel
// renders, under a keyed Suspense in page.tsx). Manual activation is inherent to links (focus, then
// Enter navigates), so arrow-key auto-navigation jank never arises.
const TABS = [
  { key: 'lessons', label: '排课' },
  { key: 'students', label: '学生' },
  { key: 'reports', label: '报告' },
  { key: 'export', label: '导出' },
  { key: 'settings', label: '设置' },
] as const

export default function TabBar({ sectionId }: { sectionId: string }) {
  const sp = useSearchParams()
  const active = sp.get('tab') ?? 'lessons'
  // 多教师改造: 设置 tab is visible to everyone who can open the section — teachers/assistants get a
  // READ-ONLY settings view (see settings-panel.tsx), owner/admin get the editable forms. No longer hidden.
  const tabs = TABS

  return (
    <nav aria-label="班级操作" className="border-line flex flex-wrap gap-4 border-b pb-2 text-sm">
      {tabs.map((t) => {
        const isActive = t.key === active
        return (
          <Link
            key={t.key}
            href={`/dashboard/teach/${sectionId}?tab=${t.key}`}
            aria-current={isActive ? 'page' : undefined}
            className={
              isActive
                ? 'text-ink font-medium underline underline-offset-8'
                : 'text-ink-muted hover:text-ink'
            }
          >
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}
