'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { getOrCreateShare, rotateShare, revokeShare } from './share-actions'
import { Button } from '@/components/ui/button'

export default function ExportPanel({
  studentId,
  token,
  shareOrigin,
}: {
  studentId: string
  token: string | null
  shareOrigin: string
}) {
  const [pending, startTransition] = useTransition()
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const shareUrl = token ? `${shareOrigin}/s/${token}` : null
  const pngUrl = `/api/export/student/${studentId}/png`
  const icsUrl = `/api/export/student/${studentId}/ics`

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setMsg('已复制链接')
    } catch {
      setMsg('复制失败，请手动复制')
    }
  }

  // B30: share-actions 在归属/权限失败时会「抛」（生产被 React #441 脱敏）。startTransition 内的
  // await 若无 try/catch，rejection 会冒泡到最近的错误边界。逐个包裹并把失败落到 setError 呈现。
  function createOrCopy() {
    if (shareUrl) {
      void copy(shareUrl)
      return
    }
    setError(null)
    startTransition(async () => {
      try {
        const { token: created } = await getOrCreateShare(studentId)
        await copy(`${shareOrigin}/s/${created}`)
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
        await rotateShare(studentId)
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
        await revokeShare(studentId)
        setMsg('已停用分享')
        router.refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : '停用失败')
      }
    })
  }

  // 「分享链接」整卡折叠：默认收起（无 open），点击 <summary> 展开。用原生 <details> 而非 useState，
  // 免额外状态、无 JS 也可开合，e2e 直接点 summary 即可。summary 的默认三角标记跨浏览器隐藏（list-none
  // + webkit marker），改用自绘 ▸，展开时随 group-open 旋转 90°。
  return (
    <details className="group border-line rounded-lg border p-4 shadow-sm">
      <summary className="text-ink-subtle flex cursor-pointer list-none items-center gap-1 text-xs font-medium select-none [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="inline-block transition-transform group-open:rotate-90">
          ▸
        </span>
        分享链接
      </summary>
      <div className="mt-3 flex flex-col gap-3">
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

        <div className="flex flex-wrap gap-2">
          <Button disabled={pending} onClick={createOrCopy}>
            {shareUrl ? '复制分享链接' : '生成分享链接'}
          </Button>
          <a
            href={pngUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="border-line text-ink hover:bg-brand-50 rounded-sm border px-3 py-1.5 text-sm"
          >
            下载图片
          </a>
          <a
            href={icsUrl}
            className="border-line text-ink hover:bg-brand-50 rounded-sm border px-3 py-1.5 text-sm"
          >
            下载 .ics
          </a>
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
      </div>
    </details>
  )
}
