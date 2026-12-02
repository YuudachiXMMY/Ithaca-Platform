'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { getOrCreateFeed, rotateFeed, revokeFeed } from './actions'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/panel'

export default function FeedPanel({
  hasFeed,
  httpsUrl,
  webcalUrl,
}: {
  hasFeed: boolean
  httpsUrl: string | null
  webcalUrl: string | null
}) {
  const [pending, startTransition] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  const router = useRouter()

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setMsg('已复制链接')
    } catch {
      setMsg('复制失败，请手动复制')
    }
  }

  // B7：requirePermission/insert 失败时 getOrCreateFeed/rotateFeed/revokeFeed 会 throw。React 19 /
  // Next 16 把 transition 内的未处理拒绝上抛到最近错误边界（dashboard/error.tsx），整段被通用错误屏
  // 替换。用 try/catch + setMsg 内联呈现错误（与项目 {ok,error}/flash 范式一致），保留面板不崩。
  function create() {
    startTransition(async () => {
      try {
        await getOrCreateFeed()
        setMsg('已生成订阅链接')
        router.refresh()
      } catch {
        setMsg('生成订阅链接失败，请稍后重试')
      }
    })
  }

  function rotate() {
    if (!window.confirm('重新生成后，旧链接会立即失效，已订阅的日历需要重新订阅。确定继续？'))
      return
    startTransition(async () => {
      try {
        await rotateFeed()
        setMsg('已重新生成链接')
        router.refresh()
      } catch {
        setMsg('重新生成链接失败，请稍后重试')
      }
    })
  }

  function revoke() {
    if (!window.confirm('停用后，该订阅链接会立即失效。确定继续？')) return
    startTransition(async () => {
      try {
        await revokeFeed()
        setMsg('已停用订阅')
        router.refresh()
      } catch {
        setMsg('停用订阅失败，请稍后重试')
      }
    })
  }

  if (!hasFeed || !httpsUrl || !webcalUrl) {
    return (
      <Panel className="flex flex-col gap-3 p-4">
        <p className="text-ink-muted text-sm">尚未生成订阅链接。</p>
        <Button disabled={pending} onClick={create} className="self-start">
          生成订阅链接
        </Button>
        {msg && (
          <p aria-live="polite" className="text-success text-xs">
            {msg}
          </p>
        )}
      </Panel>
    )
  }

  return (
    <Panel className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-1">
        <span className="text-ink-subtle text-xs font-medium">一键订阅（webcal）</span>
        <div className="flex items-center gap-2">
          <a href={webcalUrl} className="text-brand text-sm break-all hover:underline">
            {webcalUrl}
          </a>
          <button
            type="button"
            disabled={pending}
            onClick={() => copy(webcalUrl)}
            className="border-line-strong text-ink hover:bg-brand-50 shrink-0 rounded-sm border px-2 py-1 text-xs disabled:opacity-50"
          >
            复制
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-ink-subtle text-xs font-medium">手动粘贴（https）</span>
        <div className="flex items-center gap-2">
          <code className="bg-page text-ink rounded-sm px-1 py-0.5 text-sm break-all">
            {httpsUrl}
          </code>
          <button
            type="button"
            disabled={pending}
            onClick={() => copy(httpsUrl)}
            className="border-line-strong text-ink hover:bg-brand-50 shrink-0 rounded-sm border px-2 py-1 text-xs disabled:opacity-50"
          >
            复制
          </button>
        </div>
      </div>

      <div className="border-line flex gap-2 border-t pt-3">
        <Button variant="secondary" disabled={pending} onClick={rotate}>
          重新生成链接
        </Button>
        <button
          type="button"
          disabled={pending}
          onClick={revoke}
          className="border-critical/30 text-critical hover:bg-critical/10 rounded-sm border px-3 py-1 text-xs disabled:opacity-50"
        >
          停用
        </button>
      </div>

      {msg && (
        <p aria-live="polite" className="text-success text-xs">
          {msg}
        </p>
      )}
    </Panel>
  )
}
