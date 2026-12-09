import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { AuthContext } from '@/auth/context'

// R3 review (orch-review PR#41)：impersonateAdmin/stopImpersonating 之前零测试覆盖，是整个
// 代登功能(M4)唯一没有任何安全边界被锚定的一层。这个文件是纯 mock 的单元测试——不起真实
// Better Auth session，因为 impersonateUser/stopImpersonating 本身需要真实请求 headers
// (next/headers)，那部分是 Better Auth 自己的已测试代码；我们要锚定的是*这层薄 wrapper 自己的
// 编排逻辑*：四条权限边界 + "审计写入失败不能让已经真实发生的代登/退出被报告成失败"这条新修复
// 的不变量。

const { requireAuthContext } = vi.hoisted(() => ({ requireAuthContext: vi.fn() }))
vi.mock('@/auth/context', () => ({ requireAuthContext }))

const { isSuperAdmin } = vi.hoisted(() => ({ isSuperAdmin: vi.fn() }))
vi.mock('@/auth/staff-authz', () => ({ isSuperAdmin }))

const { requireStaffTarget } = vi.hoisted(() => ({ requireStaffTarget: vi.fn() }))
vi.mock('@/auth/staff', () => ({ requireStaffTarget }))

const { logAccessChange } = vi.hoisted(() => ({ logAccessChange: vi.fn() }))
vi.mock('@/auth/access-audit', () => ({ logAccessChange }))

const impersonateUser = vi.hoisted(() => vi.fn())
const stopImpersonatingApi = vi.hoisted(() => vi.fn())
vi.mock('@/auth/auth', () => ({
  auth: { api: { impersonateUser, stopImpersonating: stopImpersonatingApi } },
}))

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))

import { impersonateAdmin, stopImpersonating } from '@/app/dashboard/users/impersonate-actions'

const superCtx: AuthContext = {
  tenantId: 'org_imp',
  userId: 'u_imp_super',
  role: 'owner',
  isPlatformAdmin: true,
}

beforeEach(() => {
  vi.clearAllMocks()
  requireAuthContext.mockResolvedValue(superCtx)
  isSuperAdmin.mockReturnValue(true)
  requireStaffTarget.mockResolvedValue('admin')
  impersonateUser.mockResolvedValue(undefined)
  stopImpersonatingApi.mockResolvedValue(undefined)
  logAccessChange.mockResolvedValue(undefined)
})

describe('impersonateAdmin', () => {
  it('非超管直接拒绝，不触碰 Better Auth 或审计', async () => {
    isSuperAdmin.mockReturnValue(false)
    const res = await impersonateAdmin('u_imp_target')
    expect(res).toEqual({ ok: false, error: '无权代登' })
    expect(impersonateUser).not.toHaveBeenCalled()
    expect(logAccessChange).not.toHaveBeenCalled()
  })

  it('拒绝代登自己', async () => {
    const res = await impersonateAdmin(superCtx.userId)
    expect(res).toEqual({ ok: false, error: '不能代登自己' })
    expect(impersonateUser).not.toHaveBeenCalled()
  })

  it('目标不属于本机构时拒绝，且绝不调用 impersonateUser', async () => {
    requireStaffTarget.mockRejectedValue(new Error('该用户不属于本机构'))
    const res = await impersonateAdmin('u_imp_outsider')
    expect(res).toEqual({ ok: false, error: '该用户不属于本机构' })
    expect(impersonateUser).not.toHaveBeenCalled()
  })

  it('正常路径：代登成功后记审计，返回 {ok:true}', async () => {
    const res = await impersonateAdmin('u_imp_target')
    expect(res).toEqual({ ok: true })
    expect(impersonateUser).toHaveBeenCalledWith(
      expect.objectContaining({ body: { userId: 'u_imp_target' } }),
    )
    expect(logAccessChange).toHaveBeenCalledWith(
      superCtx,
      expect.objectContaining({ targetUserId: 'u_imp_target', action: 'impersonate' }),
    )
  })

  it('R3 核心回归：审计写入失败不能让已经真实发生的代登被报告成失败', async () => {
    logAccessChange.mockRejectedValue(new Error('ECONNREFUSED'))
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await impersonateAdmin('u_imp_target')
    // 会话已经真实切换——函数必须报告 {ok:true}，否则就是一句谎言。
    expect(res).toEqual({ ok: true })
    expect(impersonateUser).toHaveBeenCalledTimes(1)
    errSpy.mockRestore()
  })

  it('impersonateUser 本身失败时才真正返回 {ok:false}，且不会再去写审计', async () => {
    impersonateUser.mockRejectedValue(new Error('network'))
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await impersonateAdmin('u_imp_target')
    expect(res).toEqual({ ok: false, error: '代登失败' })
    expect(logAccessChange).not.toHaveBeenCalled()
    errSpy.mockRestore()
  })
})

describe('stopImpersonating', () => {
  const impersonatedCtx: AuthContext = {
    tenantId: 'org_imp',
    userId: 'u_imp_target', // ctx 本身就是被代登者
    role: 'admin',
    isPlatformAdmin: false,
    impersonatedBy: 'u_imp_super',
  }

  it('actorUserId 正确归因为 ctx.impersonatedBy，不是 ctx.userId', async () => {
    requireAuthContext.mockResolvedValue(impersonatedCtx)
    const res = await stopImpersonating()
    expect(res).toEqual({ ok: true })
    expect(logAccessChange).toHaveBeenCalledWith(
      impersonatedCtx,
      expect.objectContaining({
        actorUserId: 'u_imp_super',
        targetUserId: 'u_imp_target',
        action: 'stop_impersonate',
      }),
    )
  })

  it('不在代登状态时不写审计', async () => {
    requireAuthContext.mockResolvedValue(superCtx) // impersonatedBy 未设
    const res = await stopImpersonating()
    expect(res).toEqual({ ok: true })
    expect(logAccessChange).not.toHaveBeenCalled()
  })

  it('R3 核心回归：审计写入失败不能让已经真实恢复的会话被报告成失败', async () => {
    requireAuthContext.mockResolvedValue(impersonatedCtx)
    logAccessChange.mockRejectedValue(new Error('ECONNREFUSED'))
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await stopImpersonating()
    expect(res).toEqual({ ok: true })
    expect(stopImpersonatingApi).toHaveBeenCalledTimes(1)
    errSpy.mockRestore()
  })

  it('stopImpersonating 本身失败时返回 {ok:false}，且不会先写一条"已退出"的审计记录', async () => {
    requireAuthContext.mockResolvedValue(impersonatedCtx)
    stopImpersonatingApi.mockRejectedValue(new Error('network'))
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await stopImpersonating()
    expect(res).toEqual({ ok: false, error: '退出预览失败' })
    expect(logAccessChange).not.toHaveBeenCalled()
    errSpy.mockRestore()
  })
})
