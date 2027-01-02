'use server'

import * as Sentry from '@sentry/nextjs'
import { headers } from 'next/headers'
import { requireAuthContext } from '@/auth/context'
import { isSuperAdmin } from '@/auth/staff-authz'
import { requireStaffTarget } from '@/auth/staff'
import { logAccessChange } from '@/auth/access-audit'
import { auth } from '@/auth/auth'

export type MutResult = { ok: true } | { ok: false; error: string }

// M4: Access 页的「以该管理员视角预览」。接 Better Auth admin 插件自带的
// impersonateUser/stopImpersonating(不是自己撸一套会话切换)——它们需要真实的请求 headers
// (session cookie),所以只能在这层薄 Server Action 里调用,不能下沉到 provision.ts/staff.ts
// 那种无 headers 的 headless core。nextCookies() 插件(src/auth/auth.ts 末尾，"MUST be last")
// 会在这次 action 执行期间自动把新的会话 cookie 写回浏览器，调用方不需要手动处理 Set-Cookie。
//
// 包一层而不是直接暴露 auth.api.impersonateUser：Better Auth 自己的 ac(adminRoles:
// ['superadmin'])已经会拒绝非超管，这里的 isSuperAdmin 检查是更早、更友好的报错，以及
// "目标必须属于当前租户"这条 Better Auth 管不到的边界——它的 impersonate 是全局操作，不知道
// 租户的概念，不加这层检查，一个超管理论上能拿到任何租户任何用户的会话(本来就该能，因为超管
// 本身就是跨租户的；但显式校验一下，让这条路径的意图写在代码里，而不是"因为 Better Auth 没管"
// 而意外成立)。
export async function impersonateAdmin(targetUserId: string): Promise<MutResult> {
  const ctx = await requireAuthContext()
  if (!isSuperAdmin(ctx)) return { ok: false, error: '无权代登' }
  if (targetUserId === ctx.userId) return { ok: false, error: '不能代登自己' }
  try {
    await requireStaffTarget(ctx, targetUserId) // 抛 '该用户不属于本机构'，走下面的 catch
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '该用户不属于本机构' }
  }
  try {
    await auth.api.impersonateUser({ body: { userId: targetUserId }, headers: await headers() })
  } catch (e) {
    Sentry.captureException(e)
    console.error('impersonateAdmin: impersonateUser failed', {
      actorUserId: ctx.userId,
      targetUserId,
      error: e,
    })
    return { ok: false, error: '代登失败' }
  }
  // R3 review：上一行一旦 resolve，Better Auth 的 nextCookies() 插件已经在同一次调用里把新会话
  // cookie 同步写回浏览器——代登这时已经真实发生，不可撤销。审计失败不能再让这个函数报告
  // "失败"：那会是一句谎言（操作者已经拿到目标账号的会话了），而且会让这次最高权限的操作在
  // access_audit_log 里完全无痕。审计失败改成结构化日志单独告警，不污染返回值。
  try {
    await logAccessChange(ctx, { targetUserId, action: 'impersonate' })
  } catch (e) {
    Sentry.captureException(e)
    console.error('impersonateAdmin: audit log write failed AFTER a real impersonation', {
      actorUserId: ctx.userId,
      targetUserId,
      action: 'impersonate',
      error: e,
    })
  }
  return { ok: true }
}

// 这个函数执行时 ctx 本身就是"被代登者"的身份(ctx.userId === 代登目标)，真正的操作者是
// ctx.impersonatedBy —— 日志的 actorUserId 必须显式传它，默认值(ctx.userId)在这里是错的。
export async function stopImpersonating(): Promise<MutResult> {
  let ctx
  try {
    ctx = await requireAuthContext()
  } catch (e) {
    Sentry.captureException(e)
    console.error('stopImpersonating: requireAuthContext failed', e)
    return { ok: false, error: '退出预览失败' }
  }
  try {
    await auth.api.stopImpersonating({ headers: await headers() })
  } catch (e) {
    Sentry.captureException(e)
    console.error('stopImpersonating: stopImpersonating failed', {
      actorUserId: ctx.impersonatedBy,
      targetUserId: ctx.userId,
      error: e,
    })
    return { ok: false, error: '退出预览失败' }
  }
  // R3 review：顺序和 impersonateAdmin 对称——会话已经真实恢复之后才记审计，审计失败不能倒推
  // 回去把已经成功的"退出代登"报告成失败，否则方向相反的谎言（审计说"还在代登"但实际已经退出）。
  if (ctx.impersonatedBy) {
    try {
      await logAccessChange(ctx, {
        actorUserId: ctx.impersonatedBy,
        targetUserId: ctx.userId,
        action: 'stop_impersonate',
      })
    } catch (e) {
      Sentry.captureException(e)
      console.error(
        'stopImpersonating: audit log write failed AFTER session was already restored',
        {
          actorUserId: ctx.impersonatedBy,
          targetUserId: ctx.userId,
          action: 'stop_impersonate',
          error: e,
        },
      )
    }
  }
  return { ok: true }
}
