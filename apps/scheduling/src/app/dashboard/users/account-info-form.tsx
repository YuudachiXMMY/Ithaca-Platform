'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { updateUserInfo } from './user-actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'

// Per-row 「编辑」 affordance for a user account (家长 / 教师 / 管理员): edit display name + login email.
// Serializable props only (no function props) so an RSC tab can render it. The server tab decides WHETHER
// to render it (tier + self visibility); the Server Action + core re-check every rule (defence in depth).
// Collapsed → a small 「编辑」 button; expanded → an inline name/email form. On success it collapses and the
// router refreshes so the row shows the new values.
export default function AccountInfoForm({
  userId,
  name: initialName,
  email: initialEmail,
}: {
  userId: string
  name: string
  email: string
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(initialName)
  const [email, setEmail] = useState(initialEmail)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function submit() {
    setError(null)
    startTransition(async () => {
      const res = await updateUserInfo(userId, { name: name.trim(), email: email.trim() })
      if (!res.ok) {
        setError(res.error)
        return
      }
      setOpen(false)
      router.refresh()
    })
  }

  if (!open) {
    return (
      <Button
        variant="secondary"
        onClick={() => {
          // Re-seed from the latest server values each time the form is opened (a concurrent edit
          // elsewhere may have changed them since mount).
          setName(initialName)
          setEmail(initialEmail)
          setError(null)
          setOpen(true)
        }}
      >
        编辑
      </Button>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="flex flex-wrap items-center gap-1"
    >
      <Input
        placeholder="显示名"
        aria-label="显示名"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Input
        type="email"
        placeholder="登录邮箱"
        aria-label="登录邮箱"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="off"
      />
      <Button type="submit" disabled={pending}>
        {pending ? '保存中…' : '保存'}
      </Button>
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => {
          setOpen(false)
          setError(null)
        }}
      >
        取消
      </Button>
      {error && <span className="text-critical text-xs">{error}</span>}
    </form>
  )
}
