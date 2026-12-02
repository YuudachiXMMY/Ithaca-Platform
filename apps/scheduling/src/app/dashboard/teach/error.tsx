'use client'

import { Panel } from '@/components/ui/panel'
import { Button } from '@/components/ui/button'

// Catches errors thrown by the child [sectionId]/layout.tsx (e.g. getSectionHeader). Because an
// error.tsx renders INSIDE its own segment's layout, this renders within teach/layout.tsx — the rail
// is preserved and only the main pane shows the error card. A [sectionId]/error.tsx cannot catch its
// own layout's throws (they bubble to the parent), which is exactly why this file exists.
export default function TeachError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <Panel className="p-6 text-center">
      <p className="text-ink-muted text-sm">加载失败，请重试。</p>
      <Button className="mt-3" onClick={reset}>
        重试
      </Button>
    </Panel>
  )
}
