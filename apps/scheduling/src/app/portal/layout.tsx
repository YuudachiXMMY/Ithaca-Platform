import type { ReactNode } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { getAuthContext } from '@/auth/context'
import { isPortalRole } from '@/auth/portal'
import { forTenant } from '@/db/tenant'
import { portalLink } from '@/db/schema'
import { unreadCountForUserCore } from '@/lib/notification-core'
import { AppShell } from '@/components/shell/app-shell'
import { AccountButton } from '@/components/shell/account-button'
import { buildPortalNav } from './_nav/nav-items'
import ConsentGate from './consent-gate'

// Role-gated portal shell (parent/student only). UX-level guard ONLY — every page/action re-checks
// via requireAuthContext + requirePermission + the portalLink row scope. Renders a one-time PIPEDA
// data-notice modal (P7a-9) in place of the children until the user has acknowledged it (agreeing or
// closing the window both count as consent).
export default async function PortalLayout({ children }: { children: ReactNode }) {
  const ctx = await getAuthContext()
  if (!ctx) redirect('/login')
  if (!isPortalRole(ctx.role)) redirect('/dashboard')

  // PERF7: the portalLink read and the unread-count read are independent — run them in parallel
  // instead of two sequential round-trips on every portal render.
  const [links, unread] = await Promise.all([
    forTenant(ctx).select(portalLink, eq(portalLink.userId, ctx.userId)),
    unreadCountForUserCore(ctx),
  ])
  const needsConsent = links.length > 0 && links.some((l) => !l.consentedAt)
  // Unread badge lives in the layout (always visible), NOT a page — pages render inside the consent
  // gate and would be hidden until consent. ctx is available here (Server Component).

  const nav = buildPortalNav(unread)

  return (
    <AppShell
      nav={nav}
      title="课程门户"
      accountSlot={
        <>
          <AccountButton />
          <Link
            href="/privacy"
            className="block px-5 py-3 text-xs text-ink-muted underline hover:text-ink"
          >
            数据处理告知
          </Link>
        </>
      }
    >
      {needsConsent ? <ConsentGate /> : children}
    </AppShell>
  )
}
