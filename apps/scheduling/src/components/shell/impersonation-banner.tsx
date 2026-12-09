'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { stopImpersonating } from '@/app/dashboard/users/impersonate-actions'
import { Button } from '@/components/ui/button'

// M4: 全局横条 —— 只要当前会话是代登来的(ctx.impersonatedBy 非空，见 dashboard/layout.tsx)
// 就一直显示，不管在 /dashboard 哪个子页面，提醒操作者"你现在不是你自己"。退出后跳回
// /dashboard/users/access，回到代登发起的地方，而不是留在刚刚代登者看到的随便哪个页面。
export function ImpersonationBanner({ targetName }: { targetName: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  // stop() 曾经无条件 router.push，忽略 stopImpersonating() 的返回值——一旦 Better Auth 的
  // stopImpersonating API 调用本身失败(网络抖动等)，操作者会在毫无提示的情况下反复点
  // "退出预览"，这条失败路径连 console.error 都没有，比代登审计失败更隐蔽。镜像
  // src/app/dashboard/users/impersonate-control.tsx 的写法：失败时留在原地显示错误，
  // 不假装已经退出。
  function stop() {
    setError(null)
    startTransition(async () => {
      const res = await stopImpersonating()
      if (!res.ok) {
        setError(res.error)
        return
      }
      router.push('/dashboard/users/access')
    })
  }

  return (
    <div className="bg-critical/10 text-critical flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2 text-sm">
      <span>
        正在以 <strong className="font-semibold">{targetName}</strong> 的身份预览 ——
        这不是你自己的账号。
      </span>
      <span className="flex items-center gap-2">
        {error && <span className="text-critical text-xs">{error}</span>}
        <Button variant="critical" disabled={pending} onClick={stop}>
          {pending ? '退出中…' : '退出预览'}
        </Button>
      </span>
    </div>
  )
}
