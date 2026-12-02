import { requireAuthContext } from '@/auth/context'
import ChangePasswordForm from '@/components/change-password-form'
import LogoutButton from '@/app/dashboard/logout-button'
import { Heading } from '@/components/ui/heading'

// Portal account settings (/portal/account) — self-service password change for parent/student logins. The
// portal layout already gates to portal roles; requireAuthContext re-checks the principal. The consent gate
// in the layout still fronts this page until the family has acknowledged the data notice.
//
// 这里额外挂一个 <LogoutButton/>:侧边栏里的那份(AccountButton)在 <768px 整体 hidden,这是
// 全站唯一一处窄屏也始终可达的退出登录入口(账户页本身始终在 MobileNav 的导航项里)。
export default async function PortalAccountPage() {
  await requireAuthContext()
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-6">
      <Heading level={2}>账户设置</Heading>
      <div className="flex flex-col gap-2">
        <h3 className="text-ink-muted text-sm font-medium">修改密码</h3>
        <ChangePasswordForm />
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-ink-muted text-sm font-medium">会话</h3>
        <LogoutButton />
      </div>
    </section>
  )
}
