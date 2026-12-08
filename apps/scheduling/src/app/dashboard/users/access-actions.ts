'use server'

import { revalidatePath } from 'next/cache'
import { requireAuthContext } from '@/auth/context'
import { isSuperAdmin } from '@/auth/staff-authz'
import {
  setAdminCapabilities,
  listAdminCapabilities,
  ADMIN_CAPABILITIES,
  type AdminCapability,
} from '@/auth/admin-capabilities'
import { logAccessChange } from '@/auth/access-audit'

export type MutResult = { ok: true } | { ok: false; error: string }

// Access 页(/dashboard/users/access)的唯一 Server Action。只有超管(ctx.isPlatformAdmin，见
// src/auth/staff-authz.ts 的 isSuperAdmin)可写——跟 /dashboard/site 的 requireSiteAdmin 同一个
// 判断依据，这里不复用那个助手是因为它的错误语义是"官网控制台"专用文案，直接内联判断更清楚。
export async function updateAdminCapabilities(
  targetUserId: string,
  capabilities: AdminCapability[],
): Promise<MutResult> {
  const ctx = await requireAuthContext()
  if (!isSuperAdmin(ctx)) return { ok: false, error: '无权管理管理员权限' }
  const valid = capabilities.filter((c) => (ADMIN_CAPABILITIES as readonly string[]).includes(c))
  try {
    const before = await listAdminCapabilities(ctx, targetUserId)
    await setAdminCapabilities(ctx, targetUserId, valid)
    const added = valid.filter((c) => !before.includes(c))
    const removed = before.filter((c) => !valid.includes(c))
    const detail =
      [added.length && `授予: ${added.join('、')}`, removed.length && `收回: ${removed.join('、')}`]
        .filter(Boolean)
        .join('；') || '无变化'
    await logAccessChange(ctx, { targetUserId, action: 'update_capabilities', detail })
    revalidatePath('/dashboard/users/access')
    return { ok: true }
  } catch (e) {
    console.error('updateAdminCapabilities failed', e)
    return { ok: false, error: '保存权限失败' }
  }
}
