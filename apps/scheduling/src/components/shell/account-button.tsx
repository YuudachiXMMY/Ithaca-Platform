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
      {/* md-lg(768-1023px,图标栏)下视觉隐藏但仍可被屏幕阅读器读到——Avatar 的无图兜底分支是
          aria-hidden,这段文字是那个范围内唯一的账号可访问名称来源,不能用 `hidden`(会连可访问性树
          一起摘掉)。 */}
      <div className="sr-only min-w-0 flex-1 lg:not-sr-only lg:block">
        <p className="text-ink truncate text-sm font-semibold">{user.name || user.email}</p>
        <p className="text-ink-muted truncate text-xs">{user.email}</p>
      </div>
      <LogoutButton className="min-w-0 text-xs lg:text-sm" />
    </div>
  )
}
