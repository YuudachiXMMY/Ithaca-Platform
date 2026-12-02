'use client'

import { useState, useTransition } from 'react'
import { resetUserPassword } from './staff-actions'
import { MIN_PASSWORD_LENGTH, PASSWORD_MIN_MESSAGE } from '@/auth/password-policy'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'

// Per-row "重置密码" control for the users page (all four tabs). Serializable props only (no function
// props) so an RSC tab can render it. The server tab decides WHETHER to render it (tier + self visibility);
// the Server Action + core re-check every rule (defence in depth). On success the input collapses and a
// short confirmation shows — the operator hands the new password to the family/colleague out-of-band.
export default function ResetPasswordControl({
  targetUserId,
  label = '重置密码',
}: {
  targetUserId: string
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function submit() {
    setError(null)
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(PASSWORD_MIN_MESSAGE)
      return
    }
    startTransition(async () => {
      const res = await resetUserPassword(targetUserId, password)
      if (!res.ok) {
        setError(res.error)
        return
      }
      setPassword('')
      setOpen(false)
      setDone(true)
    })
  }

  if (!open) {
    return (
      <span className="flex items-center gap-1">
        <Button
          variant="secondary"
          onClick={() => {
            setDone(false)
            setOpen(true)
          }}
        >
          {label}
        </Button>
        {done && <span className="text-success text-xs">已重置</span>}
      </span>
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
        type="password"
        placeholder={`新密码（至少 ${MIN_PASSWORD_LENGTH} 位）`}
        aria-label="新密码"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="new-password"
      />
      <Button type="submit" disabled={pending}>
        {pending ? '重置中…' : '确认'}
      </Button>
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => {
          setOpen(false)
          setError(null)
          setPassword('')
        }}
      >
        取消
      </Button>
      {error && <span className="text-critical text-xs">{error}</span>}
    </form>
  )
}
