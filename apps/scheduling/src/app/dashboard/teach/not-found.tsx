import Link from 'next/link'
import { Panel } from '@/components/ui/panel'

// notFound() from getSectionHeader (stale / cross-tenant [sectionId]) lands here; it renders inside
// teach/layout.tsx so the rail stays and only the main pane shows the message.
export default function TeachNotFound() {
  return (
    <Panel className="p-6 text-center">
      <p className="text-ink-muted text-sm">未找到该班级，可能已被删除或不属于当前机构。</p>
      <Link
        href="/dashboard/teach"
        className="text-ink-muted hover:text-ink mt-3 inline-block text-xs underline underline-offset-4"
      >
        返回教务工作台
      </Link>
    </Panel>
  )
}
