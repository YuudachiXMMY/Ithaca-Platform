import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '@/db/admin'
import {
  course,
  classSection,
  student,
  enrollment,
  lesson,
  rescheduleRequest,
  user,
  member,
  adminCapability,
} from '@/db/schema'
import { requireAuthContext, type AuthContext } from '@/auth/context'
import { seedOrg, unseedOrg } from './helpers/seed-org'

// orch-review PR#41 C2: the 'schedule' admin_capability's own label says "查看排课并审批调课
// 申请" (view schedule AND approve reschedule requests), but f47abec only wired the checkpoint
// into courses/schedule/reports — this parallel approval surface kept relying on org-RBAC
// rescheduleRequest:['approve'/'reject'] alone, so revoking 'schedule' from an admin had zero
// effect here. These tests pin the fix at the Server Action wrapper (not reschedule-core, which
// intentionally stays capability-agnostic — core is also called by teacher/owner paths).

vi.mock('@/auth/context', async (importActual) => ({
  ...(await importActual<typeof import('@/auth/context')>()),
  requireAuthContext: vi.fn(),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import {
  approveRescheduleRequest,
  rejectRescheduleRequest,
} from '@/app/dashboard/reschedule/actions'

const asActor = (ctx: AuthContext) => vi.mocked(requireAuthContext).mockResolvedValue(ctx)

const org = 'org_resched_act'
const ownerId = 'u_resched_act_owner'
const adminId = 'u_resched_act_admin'
const studentId = 'stu_resched_act'
const sectionId = 'sec_resched_act'
const lessonId = 'les_resched_act'

const ctxFor = (userId: string, role: string): AuthContext => ({
  tenantId: org,
  userId,
  role,
  isPlatformAdmin: false,
})
const ownerCtx = ctxFor(ownerId, 'owner')
const adminCtx = ctxFor(adminId, 'admin')

const origStart = new Date(Date.now() + 86_400_000)
const origEnd = new Date(Date.now() + 90_000_000)
const reqStart = new Date(Date.now() + 2 * 86_400_000)
const reqEnd = new Date(Date.now() + 2 * 86_400_000 + 3_600_000)

const cleanup = async () => {
  await db.delete(rescheduleRequest).where(eq(rescheduleRequest.tenantId, org))
  await db.delete(enrollment).where(eq(enrollment.tenantId, org))
  await db.delete(lesson).where(eq(lesson.tenantId, org))
  await db.delete(classSection).where(eq(classSection.tenantId, org))
  await db.delete(student).where(eq(student.tenantId, org))
  await db.delete(course).where(eq(course.tenantId, org))
  await db.delete(adminCapability).where(eq(adminCapability.tenantId, org))
  await db.delete(member).where(eq(member.organizationId, org))
  await db.delete(user).where(eq(user.id, ownerId))
  await db.delete(user).where(eq(user.id, adminId))
  await unseedOrg(org)
}

let reqId: string

async function seed() {
  await cleanup()
  await seedOrg(org)
  const now = new Date()
  await db.insert(user).values([
    { id: ownerId, name: 'O', email: 'resched-act-o@x.com', emailVerified: true },
    { id: adminId, name: 'A', email: 'resched-act-a@x.com', emailVerified: true },
  ])
  await db.insert(member).values([
    { id: 'm_ra_owner', organizationId: org, userId: ownerId, role: 'owner', createdAt: now },
    { id: 'm_ra_admin', organizationId: org, userId: adminId, role: 'admin', createdAt: now },
  ])
  await db.insert(course).values({ id: 'c_resched_act', tenantId: org, title: '待审批课程' })
  await db.insert(classSection).values({
    id: sectionId,
    tenantId: org,
    courseId: 'c_resched_act',
    name: 'RA',
    teacherId: ownerId,
    capacity: 5,
  })
  await db.insert(student).values({ id: studentId, tenantId: org, name: '学生乙' })
  await db.insert(enrollment).values({ tenantId: org, studentId, sectionId, status: 'active' })
  await db.insert(lesson).values({
    id: lessonId,
    tenantId: org,
    sectionId,
    teacherId: ownerId,
    startAt: origStart,
    endAt: origEnd,
    status: 'scheduled',
  })
  reqId = `req_resched_act_${Math.random().toString(36).slice(2)}`
  await db.insert(rescheduleRequest).values({
    id: reqId,
    tenantId: org,
    lessonId,
    studentId,
    requestedById: studentId,
    requestedStartAt: reqStart,
    requestedEndAt: reqEnd,
    status: 'pending',
  })
}

describe('approveRescheduleRequest / rejectRescheduleRequest — M3 schedule capability gate', () => {
  beforeEach(seed)
  afterAll(cleanup)

  it('拒绝缺 schedule 能力的 admin 批准调课 —— 修复前这条路径完全不查 admin_capability', async () => {
    // requireAdminCapability sits outside the try block here, mirroring how the pre-existing
    // requirePermission check in this exact function already behaves on denial (throws past the
    // function rather than resolving {ok:false}) — this file's established contract, not something
    // this fix changes.
    asActor(adminCtx)
    await expect(approveRescheduleRequest(reqId)).rejects.toThrow('FORBIDDEN')
    const [row] = await db.select().from(rescheduleRequest).where(eq(rescheduleRequest.id, reqId))
    expect(row.status).toBe('pending')
  })

  it('拒绝缺 schedule 能力的 admin 拒绝调课', async () => {
    asActor(adminCtx)
    await expect(rejectRescheduleRequest(reqId)).rejects.toThrow('FORBIDDEN')
    const [row] = await db.select().from(rescheduleRequest).where(eq(rescheduleRequest.id, reqId))
    expect(row.status).toBe('pending')
  })

  it('授予 schedule 能力后,admin 批准调课恢复正常', async () => {
    await db.insert(adminCapability).values({
      id: 'cap_ra_admin_schedule',
      tenantId: org,
      userId: adminId,
      capability: 'schedule',
    })
    asActor(adminCtx)
    const res = await approveRescheduleRequest(reqId)
    expect(res.ok).toBe(true)
  })

  it('owner 不受 M3 能力体系约束 —— 批准/拒绝不应被这次修复误伤', async () => {
    asActor(ownerCtx)
    const res = await approveRescheduleRequest(reqId)
    expect(res.ok).toBe(true)
  })
})
