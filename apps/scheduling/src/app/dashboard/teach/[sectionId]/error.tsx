'use client'

import { Panel } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'

// Panel-level reset boundary: catches throws from page.tsx (the tab panels). Header/tab bar (in this
// segment's layout) stay put; only the panel area resets.
export default function SectionTabError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <Panel className="p-6 text-center">
      <p className="text-ink-muted text-sm">该内容加载失败，请重试。</p>
      <Button className="mt-3" onClick={reset}>
        重试
      </Button>
    </Panel>
  )
}
