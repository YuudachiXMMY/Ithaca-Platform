import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest'
import { inArray } from 'drizzle-orm'
import { db } from '@/db'
import { adminDb } from '@/db/admin'
import { organization, user, member, adminCapability } from '@/db/schema'
import type { AuthContext } from '@/auth/context'

// H9 同款 mock（见 tests/authorize-page-guard.test.ts）：notFound() 必须是框架中断而不是
// 抛错，所以用非抛出的 spy 断言是否被调用，而不是断言抛了什么。
const { notFound } = vi.hoisted(() => ({ notFound: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound }))

import {
  requireAdminCapabilityPage,
  requireAdminCapability,
  canAdminCapability,
} from '@/auth/admin-capability-gate'
import { setAdminCapabilities } from '@/auth/admin-capabilities'
import { AuthError } from '@/auth/context'

beforeEach(() => notFound.mockClear())

const org = 'org_cap_gate'
const ownerId = 'u_cap_gate_owner'
const adminId = 'u_cap_gate_admin' // 持有 people 能力，不持有 courses
const teacherId = 'u_cap_gate_teacher'

const ctxFor = (userId: string, role: string, isPlatformAdmin = false): AuthContext => ({
  tenantId: org,
  userId,
  role,
  isPlatformAdmin,
})

const cleanup = async () => {
  await adminDb
    .delete(adminCapability)
    .where(inArray(adminCapability.userId, [ownerId, adminId, teacherId]))
  await db.delete(member).where(inArray(member.organizationId, [org]))
  await db.delete(user).where(inArray(user.id, [ownerId, adminId, teacherId]))
  await db.delete(organization).where(inArray(organization.id, [org]))
}

describe('admin-capability-gate (DB integration)', () => {
  beforeAll(async () => {
    await cleanup()
    const now = new Date()
    await db.insert(organization).values({ id: org, name: 'Cap Gate', slug: org, createdAt: now })
    await db.insert(user).values([
      { id: ownerId, name: 'Owner', email: 'cap_gate_owner@x.com', emailVerified: true },
      { id: adminId, name: 'Admin', email: 'cap_gate_admin@x.com', emailVerified: true },
      { id: teacherId, name: 'Teacher', email: 'cap_gate_teacher@x.com', emailVerified: true },
    ])
    await db.insert(member).values([
      {
        id: 'm_cap_gate_owner',
        organizationId: org,
        userId: ownerId,
        role: 'owner',
        createdAt: now,
      },
      {
        id: 'm_cap_gate_admin',
        organizationId: org,
        userId: adminId,
        role: 'admin',
        createdAt: now,
      },
      {
        id: 'm_cap_gate_teacher',
        organizationId: org,
        userId: teacherId,
        role: 'teacher',
        createdAt: now,
      },
    ])
    await setAdminCapabilities(ctxFor(adminId, 'admin'), adminId, ['people'])
  })
  afterAll(cleanup)

  it('owner 永远全通过，不查权限表', async () => {
    await requireAdminCapabilityPage(ctxFor(ownerId, 'owner'), 'courses')
    expect(notFound).not.toHaveBeenCalled()
    await expect(
      requireAdminCapability(ctxFor(ownerId, 'owner'), 'courses'),
    ).resolves.toBeUndefined()
  })

  it('平台超管永远全通过，不查权限表', async () => {
    await requireAdminCapabilityPage(ctxFor(adminId, 'admin', true), 'courses')
    expect(notFound).not.toHaveBeenCalled()
  })

  it('teacher 完全不受这张表约束（即使没有任何授权行）', async () => {
    await requireAdminCapabilityPage(ctxFor(teacherId, 'teacher'), 'courses')
    expect(notFound).not.toHaveBeenCalled()
  })

  // R3 review：assistant 和 teacher 共享同一条 isAdminRole() 判断分支（不是硬编码角色名），
  // 之前的覆盖只验证了 teacher 一侧，补上 assistant 侧让这条矩阵真正齐五种角色。
  it('assistant 完全不受这张表约束（即使没有任何授权行）', async () => {
    await requireAdminCapabilityPage(ctxFor('u_cap_gate_assistant_unused', 'assistant'), 'courses')
    expect(notFound).not.toHaveBeenCalled()
    await expect(
      requireAdminCapability(ctxFor('u_cap_gate_assistant_unused', 'assistant'), 'courses'),
    ).resolves.toBeUndefined()
  })

  it('常规 admin：持有的能力放行，缺失的能力被拦（页面用 notFound）', async () => {
    await requireAdminCapabilityPage(ctxFor(adminId, 'admin'), 'people')
    expect(notFound).not.toHaveBeenCalled()

    await requireAdminCapabilityPage(ctxFor(adminId, 'admin'), 'courses')
    expect(notFound).toHaveBeenCalledTimes(1)
  })

  it('常规 admin：缺失的能力被拦（Server Action 用抛 AuthError，不调 notFound）', async () => {
    await expect(requireAdminCapability(ctxFor(adminId, 'admin'), 'courses')).rejects.toThrow(
      AuthError,
    )
    expect(notFound).not.toHaveBeenCalled()
  })

  // canAdminCapability 是 requireAdminCapability 的布尔镜像（共享同一个 isCapabilityGated
  // 短路 + hasAdminCapability 查询），给 UI 渲染层用，不抛错也不调 notFound。
  describe('canAdminCapability', () => {
    it('owner 永远返回 true，不查权限表', async () => {
      await expect(canAdminCapability(ctxFor(ownerId, 'owner'), 'courses')).resolves.toBe(true)
    })

    it('平台超管永远返回 true', async () => {
      await expect(
        canAdminCapability(ctxFor(adminId, 'admin', true), 'courses'),
      ).resolves.toBe(true)
    })

    it('teacher/assistant 不受这张表约束，永远返回 true', async () => {
      await expect(canAdminCapability(ctxFor(teacherId, 'teacher'), 'courses')).resolves.toBe(
        true,
      )
      await expect(
        canAdminCapability(ctxFor('u_cap_gate_assistant_unused', 'assistant'), 'courses'),
      ).resolves.toBe(true)
    })

    it('常规 admin：持有的能力返回 true，缺失的能力返回 false（不抛错）', async () => {
      await expect(canAdminCapability(ctxFor(adminId, 'admin'), 'people')).resolves.toBe(true)
      await expect(canAdminCapability(ctxFor(adminId, 'admin'), 'courses')).resolves.toBe(false)
    })
  })
})
