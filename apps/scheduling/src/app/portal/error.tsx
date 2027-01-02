'use client'

import * as Sentry from '@sentry/nextjs'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'

// H10: route-segment error boundary for the family portal. Without it, ANY error thrown while
// rendering a portal Server Component (a transient DB blip, a slow query) bubbles past the portal
// layout to the root global-error boundary, which REPLACES the entire document — the least technical
// users (parents/students on mobile) lose the whole app shell. This contains the failure to the
// content area and offers an in-place recovery instead.
export default function PortalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    Sentry.captureException(error)
    console.error(error)
  }, [error])

  return (
    <section className="border-critical/30 bg-critical/10 flex flex-col items-start gap-4 rounded-lg border p-6 shadow-sm">
      <div className="flex flex-col gap-1">
        <h2 className="text-critical text-base font-semibold">内容加载出错</h2>
        <p className="text-critical text-sm">
          页面暂时无法加载。请点击重试；若反复出现，请稍后再试。
        </p>
        {error.digest && <p className="text-critical mt-1 text-xs">错误编号：{error.digest}</p>}
      </div>
      <div className="flex gap-2">
        <Button onClick={reset}>重试</Button>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          刷新页面
        </Button>
      </div>
    </section>
  )
}
