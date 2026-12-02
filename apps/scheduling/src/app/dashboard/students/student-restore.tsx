'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { restoreStudent } from './actions'
import { Button } from '@/components/ui/button'

// Restore button for an archived student (paired with StudentForm's 归档 action).
export default function StudentRestore({ studentId }: { studentId: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function restore() {
    setError(null)
    startTransition(async () => {
      try {
        // B29: restoreStudent 现在返回判别式 {ok,error}（不再抛业务错误）——按 res.ok 分支。
        const res = await restoreStudent(studentId)
        if (!res.ok) {
          setError(res.error)
          return
        }
        router.refresh()
      } catch (e) {
        // requireAuthContext/requirePermission 等框架级错误仍会抛——兜底提示。
        setError(e instanceof Error ? e.message : '恢复失败')
      }
    })
  }

  return (
    <span className="flex items-center gap-1">
      <Button variant="secondary" disabled={pending} onClick={restore}>
        {pending ? '恢复中…' : '恢复'}
      </Button>
      {error && <span className="text-critical text-xs">{error}</span>}
    </span>
  )
}
