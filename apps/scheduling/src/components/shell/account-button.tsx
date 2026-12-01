'use client'

import { authClient } from '@/auth/client'
import { Avatar } from '@/components/ui/avatar'
import LogoutButton from '@/app/dashboard/logout-button'

export function AccountButton() {
  const { data } = authClient.useSession()
  const user = data?.user
  if (!user) return null

  return (
    <div className="border-line flex items-center gap-3 overflow-hidden border-t px-3 py-4">
      <Avatar name={user.name || user.email} src={user.image} size="md" />
      <div className="hidden min-w-0 flex-1 lg:block">
        <p className="text-ink truncate text-sm font-semibold">{user.name || user.email}</p>
        <p className="text-ink-muted truncate text-xs">{user.email}</p>
      </div>
      <LogoutButton className="min-w-0 text-xs lg:text-sm" />
    </div>
  )
}
