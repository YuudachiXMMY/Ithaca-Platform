'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/auth/client'
import { cn } from '@/lib/cn'

// Ends the better-auth session (clears the cookie) then bounces to /login. The dashboard layout
// guard also redirects unauthenticated requests, so router.refresh() re-runs it as a backstop.
export default function LogoutButton({ className }: { className?: string } = {}) {
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function signOut() {
    startTransition(async () => {
      await authClient.signOut()
      router.push('/login')
      router.refresh()
    })
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={pending}
      // whitespace-nowrap:侧边栏图标栏(82px)宽度下,没有这个"退出登录"四个汉字会被逐字换行堆叠,
      // 不是省略号截断。父容器(AccountButton)负责 overflow-hidden。
      className={cn(
        'whitespace-nowrap text-neutral-500 hover:text-neutral-900 hover:underline disabled:opacity-50',
        className,
      )}
    >
      {pending ? '退出中…' : '退出登录'}
    </button>
  )
}
