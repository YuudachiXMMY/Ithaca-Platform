'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deactivatePortalUser, reactivatePortalUser } from './user-actions'
import { Button } from '@/components/ui/button'

// M0.3: 家长(门户)账号的启用/停用 —— 镜像 staff-controls.tsx 的 StaffActiveToggle,但调用
// deactivatePortalUser/reactivatePortalUser(权限档是 member:create,不是管理员专属）。
export function PortalActiveToggle({ userId, banned }: { userId: string; banned: boolean }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function toggle() {
    setError(null)
    startTransition(async () => {
      const res = banned ? await reactivatePortalUser(userId) : await deactivatePortalUser(userId)
      if (!res.ok) {
        setError(res.error)
        return
      }
      router.refresh()
    })
  }

  return (
    <span className="flex items-center gap-1">
      <Button variant={banned ? 'secondary' : 'critical'} disabled={pending} onClick={toggle}>
        {pending ? '处理中…' : banned ? '启用' : '停用'}
      </Button>
      {error && <span className="text-critical text-xs">{error}</span>}
    </span>
  )
}
