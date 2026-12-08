'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { impersonateAdmin } from './impersonate-actions'
import { Button } from '@/components/ui/button'

// M4: Access 页每行的「以该管理员视角预览」按钮。成功后跳 /dashboard —— 代登后 ctx.isPlatformAdmin
// 变成 false(目标是常规 admin，不是超管)，留在 /dashboard/users/access 只会被页面自己的超管门槛
// 立刻弹回 /dashboard/users，不如直接导去员工主页，正好是"预览这个管理员实际看到什么"的落点。
export function ImpersonateControl({ userId }: { userId: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function run() {
    setError(null)
    startTransition(async () => {
      const res = await impersonateAdmin(userId)
      if (!res.ok) {
        setError(res.error)
        return
      }
      router.push('/dashboard')
    })
  }

  return (
    <span className="flex items-center gap-1">
      <Button variant="secondary" disabled={pending} onClick={run}>
        {pending ? '切换中…' : '以此身份预览'}
      </Button>
      {error && <span className="text-critical text-xs">{error}</span>}
    </span>
  )
}
