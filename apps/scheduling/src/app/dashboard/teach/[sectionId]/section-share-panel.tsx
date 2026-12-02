'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  getOrCreateSectionShare,
  rotateSectionShare,
  revokeSectionShare,
} from './section-share-actions'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/panel'

// 功能2 — section mirror of students/export-panel.tsx. Generate / copy / rotate / revoke a public
// /sec/{token} link for THIS class section.
export default function SectionSharePanel({
  sectionId,
  token,
  shareOrigin,
}: {
  sectionId: string
  token: string | null
  shareOrigin: string
}) {
  const [pending, startTransition] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const shareUrl = token ? `${shareOrigin}/sec/${token}` : null
  // 班级日历订阅: the SAME capability token, served as a live text/calendar feed. Rotating/revoking the
  // share link above also invalidates this subscription (both resolve the one sectionShareLink row).
  const calendarUrl = token ? `${shareOrigin}/api/calendar/section/${token}` : null

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setMsg('已复制链接')
    } catch {
      setMsg('复制失败，请手动复制')
    }
  }

  // section-share-actions 在归属/权限失败时会「抛」（生产被 React #441 脱敏）。startTransition 内的
  // await 若无 try/catch，rejection 会冒泡到最近的错误边界。逐个包裹并把失败落到 setError 呈现。
  function createOrCopy() {
    if (shareUrl) {
      void copy(shareUrl)
      return
    }
    setError(null)
    startTransition(async () => {
      try {
        const { token: created } = await getOrCreateSectionShare(sectionId)
        await copy(`${shareOrigin}/sec/${created}`)
        setMsg('已生成并复制分享链接')
        router.refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : '生成分享链接失败')
      }
    })
  }

  function rotate() {
    if (!window.confirm('重新生成后，旧链接会立即失效。确定继续？')) return
    setError(null)
    startTransition(async () => {
      try {
        await rotateSectionShare(sectionId)
        setMsg('已重新生成链接')
        router.refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : '重新生成失败')
      }
    })
  }

  function revoke() {
    if (!window.confirm('停用后，该分享链接会立即失效。确定继续？')) return
    setError(null)
    startTransition(async () => {
      try {
        await revokeSectionShare(sectionId)
        setMsg('已停用分享')
        router.refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : '停用失败')
      }
    })
  }

  return (
    <Panel className="flex flex-col gap-3 p-4">
      <span className="text-ink text-sm font-medium">班级课表分享链接</span>
      {shareUrl ? (
        <div className="flex flex-col gap-1">
          <span className="text-ink-subtle text-xs font-medium">分享链接</span>
          <div className="flex items-center gap-2">
            <code className="bg-page text-ink rounded-sm px-1 py-0.5 text-sm break-all">
              {shareUrl}
            </code>
            <button
              type="button"
              disabled={pending}
              onClick={() => copy(shareUrl)}
              className="border-line-strong text-ink hover:bg-brand-50 shrink-0 rounded-sm border px-2 py-1 text-xs disabled:opacity-50"
            >
              复制
            </button>
          </div>
        </div>
      ) : (
        <p className="text-ink-muted text-sm">尚未生成分享链接。</p>
      )}

      {calendarUrl && (
        <div className="border-line flex flex-col gap-1 border-t pt-3">
          <span className="text-ink-subtle text-xs font-medium">日历订阅（.ics）</span>
          <div className="flex items-center gap-2">
            <code className="bg-page text-ink rounded-sm px-1 py-0.5 text-sm break-all">
              {calendarUrl}
            </code>
            <button
              type="button"
              disabled={pending}
              onClick={() => copy(calendarUrl)}
              className="border-line-strong text-ink hover:bg-brand-50 shrink-0 rounded-sm border px-2 py-1 text-xs disabled:opacity-50"
            >
              复制
            </button>
          </div>
          <p className="text-ink-subtle text-xs">
            在日历应用中选择「添加订阅日历 / 从 URL 订阅」并粘贴此链接，课表会自动同步更新。
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={createOrCopy}>
          {shareUrl ? '复制分享链接' : '生成分享链接'}
        </Button>
      </div>

      {shareUrl && (
        <div className="border-line flex gap-2 border-t pt-3">
          <Button variant="secondary" disabled={pending} onClick={rotate}>
            重新生成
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
      )}

      {msg && <p className="text-success text-xs">{msg}</p>}
      {error && <p className="text-critical text-xs">{error}</p>}
    </Panel>
  )
}
