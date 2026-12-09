import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { inArray } from 'drizzle-orm'
import { db } from '@/db'
import { adminDb } from '@/db/admin'
import { organization, user, member, accessAuditLog } from '@/db/schema'
import type { AuthContext } from '@/auth/context'
import { logAccessChange, listRecentAccessAudit } from '@/auth/access-audit'

// M5: 访问变更审计日志的 CRUD，DB 集成测试（镜像 admin-capabilities.test.ts 的风格）。
const orgA = 'org_audit_a'
const orgB = 'org_audit_b'
const actorId = 'u_audit_actor'
const targetId = 'u_audit_target'

const ctxFor = (tenantId: string, userId: string): AuthContext => ({
  tenantId,
  userId,
  role: 'admin',
  isPlatformAdmin: false,
})

const cleanup = async () => {
  await adminDb.delete(accessAuditLog).where(inArray(accessAuditLog.tenantId, [orgA, orgB]))
  await db.delete(member).where(inArray(member.organizationId, [orgA, orgB]))
  await db.delete(user).where(inArray(user.id, [actorId, targetId]))
  await db.delete(organization).where(inArray(organization.id, [orgA, orgB]))
}

describe('access-audit (DB integration)', () => {
  beforeAll(async () => {
    await cleanup()
    const now = new Date()
    await db.insert(organization).values([
      { id: orgA, name: 'Audit A', slug: orgA, createdAt: now },
      { id: orgB, name: 'Audit B', slug: orgB, createdAt: now },
    ])
    await db.insert(user).values([
      { id: actorId, name: 'Actor', email: 'audit_actor@x.com', emailVerified: true },
      { id: targetId, name: 'Target', email: 'audit_target@x.com', emailVerified: true },
    ])
    await db.insert(member).values([
      { id: 'm_audit_actor', organizationId: orgA, userId: actorId, role: 'owner', createdAt: now },
      {
        id: 'm_audit_target',
        organizationId: orgA,
        userId: targetId,
        role: 'admin',
        createdAt: now,
      },
    ])
  })
  afterAll(cleanup)

  it('默认 actorUserId 取 ctx.userId，按时间倒序返回', async () => {
    await logAccessChange(ctxFor(orgA, actorId), {
      targetUserId: targetId,
      action: 'update_capabilities',
      detail: '授予: people',
    })
    await logAccessChange(ctxFor(orgA, actorId), {
      targetUserId: targetId,
      action: 'impersonate',
    })
    const entries = await listRecentAccessAudit(ctxFor(orgA, actorId))
    expect(entries).toHaveLength(2)
    expect(entries[0]!.action).toBe('impersonate') // 最新的在前
    expect(entries[0]!.actorUserId).toBe(actorId)
    expect(entries[1]!.detail).toBe('授予: people')
  })

  it('actorUserId 可显式覆盖（代登结束时 ctx.userId 是被代登者，不是真正的操作者）', async () => {
    await logAccessChange(ctxFor(orgA, targetId), {
      actorUserId: actorId,
      targetUserId: targetId,
      action: 'stop_impersonate',
    })
    const entries = await listRecentAccessAudit(ctxFor(orgA, actorId))
    const stopEntry = entries.find((e) => e.action === 'stop_impersonate')
    expect(stopEntry?.actorUserId).toBe(actorId) // 不是 targetId
  })

  it('limit 参数生效', async () => {
    const entries = await listRecentAccessAudit(ctxFor(orgA, actorId), 1)
    expect(entries).toHaveLength(1)
  })

  it('跨租户隔离：B 租户看不到 A 租户的记录', async () => {
    const entries = await listRecentAccessAudit(ctxFor(orgB, actorId))
    expect(entries).toEqual([])
  })
})
