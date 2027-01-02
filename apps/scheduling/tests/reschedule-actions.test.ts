import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest'
import { eq, inArray } from 'drizzle-orm'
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

// 'schedule' admin_capability 的标签写的是"查看排课并审批调课申请"，但最初接入 M3 检查点时只
// 覆盖了 courses/schedule/reports 三个页面的写操作，这条审批的平行路径此前只依赖组织 RBAC 的
// rescheduleRequest:['approve'/'reject']——收回 admin 的 'schedule' 能力对这里毫无影响。这些
// 测试把修复钉在 Server Action 包装层(不是 reschedule-core，它故意保持与能力无关——core 同时
// 被 teacher/owner 路径调用)。

vi.mock('@/auth/context', async (importActual) => ({
  ...(await importActual<typeof import('@/auth/context')>()),
  requireAuthContext: vi.fn(),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

// review-pr #56 的 Important 发现：这两个 action 漏了 0cec6ce 对其余 6 个文件做的"先过滤已知
// BusinessError、命中就直接返回，落到 fallback 才上报 Sentry"顺序修复。下面的 captureExceptionMock
// 用来钉住它——没有它，并发审批/拒绝的正常竞态会被当真实异常上报。
// vi.mock 工厂会被提升到文件最顶端，早于下面静态 import 触发的模块加载——必须用 vi.hoisted
// 让 captureExceptionMock 的初始化跟着一起提升，否则工厂执行时它还在 TDZ 里。
const { captureExceptionMock } = vi.hoisted(() => ({ captureExceptionMock: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException: captureExceptionMock }))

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
  await db.delete(user).where(inArray(user.id, [ownerId, adminId]))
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
    // requireAdminCapability 放在这个函数的 try 外面，和同一函数里既有的 requirePermission
    // 检查拒绝时的行为一致(直接抛过函数、而不是 resolve {ok:false})——这是这个文件本来的
    // 约定，不是这次修复引入的新行为。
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

  it('授予 schedule 能力后,admin 拒绝调课恢复正常', async () => {
    await db.insert(adminCapability).values({
      id: 'cap_ra_admin_schedule',
      tenantId: org,
      userId: adminId,
      capability: 'schedule',
    })
    asActor(adminCtx)
    const res = await rejectRescheduleRequest(reqId)
    expect(res.ok).toBe(true)
  })

  it('owner 不受 M3 能力体系约束 —— 批准/拒绝不应被这次修复误伤', async () => {
    asActor(ownerCtx)
    const res = await approveRescheduleRequest(reqId)
    expect(res.ok).toBe(true)
  })

  it('owner 不受 M3 能力体系约束 —— 拒绝调课同样不受影响', async () => {
    asActor(ownerCtx)
    const res = await rejectRescheduleRequest(reqId)
    expect(res.ok).toBe(true)
  })
})

describe('approveRescheduleRequest / rejectRescheduleRequest — Sentry 上报跳过已知业务错误', () => {
  beforeEach(seed)
  afterAll(cleanup)

  it('并发二次批准命中 BusinessError(申请已处理) 时不应上报 Sentry', async () => {
    asActor(ownerCtx)
    const first = await approveRescheduleRequest(reqId)
    expect(first.ok).toBe(true)
    captureExceptionMock.mockClear()
    const second = await approveRescheduleRequest(reqId)
    expect(second).toMatchObject({ ok: false, error: '申请已处理' })
    expect(captureExceptionMock).not.toHaveBeenCalled()
  })

  it('并发二次拒绝命中 BusinessError(申请已处理) 时不应上报 Sentry', async () => {
    asActor(ownerCtx)
    const first = await rejectRescheduleRequest(reqId)
    expect(first.ok).toBe(true)
    captureExceptionMock.mockClear()
    const second = await rejectRescheduleRequest(reqId)
    expect(second).toMatchObject({ ok: false, error: '申请已处理' })
    expect(captureExceptionMock).not.toHaveBeenCalled()
  })

  // 反例：证明上面两条"不上报"不是因为 Sentry 被整体静音了——一个真正意外的错误(备注超长
  // 触发 rejectRescheduleNoteSchema 的 ZodError，不是 BusinessError)必须仍然落到 fallback
  // 分支并调用 Sentry.captureException。
  it('真正意外的错误(备注超长触发 ZodError)仍然会上报 Sentry', async () => {
    asActor(ownerCtx)
    captureExceptionMock.mockClear()
    const res = await rejectRescheduleRequest(reqId, 'x'.repeat(501))
    expect(res.ok).toBe(false)
    expect(captureExceptionMock).toHaveBeenCalledTimes(1)
  })
})
