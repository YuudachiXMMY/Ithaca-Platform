'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { stopImpersonating } from '@/app/dashboard/users/impersonate-actions'
import { Button } from '@/components/ui/button'

// M4: 全局横条 —— 只要当前会话是代登来的(ctx.impersonatedBy 非空，见 dashboard/layout.tsx)
// 就一直显示，不管在 /dashboard 哪个子页面，提醒操作者"你现在不是你自己"。退出后跳回
// /dashboard/users/access，回到代登发起的地方，而不是留在刚刚代登者看到的随便哪个页面。
export function ImpersonationBanner({ targetName }: { targetName: string }) {
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function stop() {
    startTransition(async () => {
      await stopImpersonating()
      router.push('/dashboard/users/access')
    })
  }

  return (
    <div className="bg-critical/10 text-critical flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2 text-sm">
      <span>
        正在以 <strong className="font-semibold">{targetName}</strong> 的身份预览 ——
        这不是你自己的账号。
      </span>
      <Button variant="critical" disabled={pending} onClick={stop}>
        {pending ? '退出中…' : '退出预览'}
      </Button>
    </div>
  )
}
