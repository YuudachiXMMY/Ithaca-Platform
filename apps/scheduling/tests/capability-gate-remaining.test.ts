import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '@/db/admin'
import { adminCapability, course, student } from '@/db/schema'
import type { AuthContext } from '@/auth/context'
import { seedOrg, unseedOrg } from './helpers/seed-org'

// The M3 write-action checkpoints in courses/actions.ts, schedule/actions.ts and
// students/actions.ts (createCourse/createLessonAction/createStudent/exportStudents) had no
// "admin without the capability" test anywhere in the suite — only archiveSection/restoreSection
// (tests/section-archive.test.ts) were pinned. This file rounds out that coverage with one
// representative write + the students export per file. This is a deliberate sampling strategy,
// not exhaustive coverage: courses/schedule/students 三个文件里还有多个调用点共享同一个
// requireAdminCapability 调用，没有逐一单独锚定——它们都调用同一个已经被
// admin-capability-gate.test.ts 充分测试过的函数，这里只验证"这一类检查点接进 Server Action
// 之后确实生效"，不是在重新测 requireAdminCapability 本身。

const { requireAuthContext } = vi.hoisted(() => ({ requireAuthContext: vi.fn() }))
vi.mock('@/auth/context', async (importActual) => ({
  ...(await importActual<typeof import('@/auth/context')>()),
  requireAuthContext,
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const { scheduleLessonCore } = vi.hoisted(() => ({ scheduleLessonCore: vi.fn() }))
vi.mock('@/lib/schedule-core', async (importActual) => ({
  ...(await importActual<typeof import('@/lib/schedule-core')>()),
  scheduleLessonCore,
}))

import { createCourse } from '@/app/dashboard/courses/actions'
import { createLessonAction } from '@/app/dashboard/schedule/actions'
import { createStudent, exportStudents } from '@/app/dashboard/students/actions'

const org = 'org_cap_remain'
const adminId = 'u_cap_remain_admin'
const ownerId = 'u_cap_remain_owner'
const adminCtx: AuthContext = {
  tenantId: org,
  userId: adminId,
  role: 'admin',
  isPlatformAdmin: false,
}
const ownerCtx: AuthContext = {
  tenantId: org,
  userId: ownerId,
  role: 'owner',
  isPlatformAdmin: false,
}

const grant = (capability: 'courses' | 'schedule' | 'people' | 'exports') =>
  db
    .insert(adminCapability)
    .values({ id: `cap_rem_${adminId}_${capability}`, tenantId: org, userId: adminId, capability })

const cleanup = async () => {
  await db.delete(adminCapability).where(eq(adminCapability.tenantId, org))
  await db.delete(student).where(eq(student.tenantId, org))
  await db.delete(course).where(eq(course.tenantId, org))
  await unseedOrg(org)
}

beforeEach(async () => {
  vi.clearAllMocks()
  await cleanup()
  await seedOrg(org)
  requireAuthContext.mockResolvedValue(adminCtx)
  scheduleLessonCore.mockResolvedValue({ ok: true, lesson: { id: 'l1' } })
})
afterAll(cleanup)

describe('courses/actions — createCourse M3 courses capability gate', () => {
  it('缺 courses 能力的 admin 被拒绝，没有任何课程被插入', async () => {
    await expect(createCourse({ title: '新课程' })).rejects.toThrow('FORBIDDEN')
    const rows = await db.select().from(course).where(eq(course.tenantId, org))
    expect(rows).toEqual([])
  })

  it('授予 courses 能力后放行', async () => {
    await grant('courses')
    const res = await createCourse({ title: '新课程' })
    expect(res.ok).toBe(true)
    const rows = await db.select().from(course).where(eq(course.tenantId, org))
    expect(rows).toHaveLength(1)
  })

  it('owner 不受约束', async () => {
    requireAuthContext.mockResolvedValue(ownerCtx)
    const res = await createCourse({ title: '新课程' })
    expect(res.ok).toBe(true)
  })
})

describe('schedule/actions — createLessonAction M3 schedule capability gate', () => {
  const lessonInput = {
    sectionId: 's1',
    startAt: new Date(Date.now() + 86_400_000).toISOString(),
    endAt: new Date(Date.now() + 90_000_000).toISOString(),
  }

  it('缺 schedule 能力的 admin 被拒绝，scheduleLessonCore 从不被调用', async () => {
    await expect(createLessonAction(lessonInput)).rejects.toThrow('FORBIDDEN')
    expect(scheduleLessonCore).not.toHaveBeenCalled()
  })

  it('授予 schedule 能力后放行', async () => {
    await grant('schedule')
    const res = await createLessonAction(lessonInput)
    expect(res).toEqual({ ok: true, lesson: { id: 'l1' } })
  })

  it('owner 不受约束', async () => {
    requireAuthContext.mockResolvedValue(ownerCtx)
    const res = await createLessonAction(lessonInput)
    expect(res).toEqual({ ok: true, lesson: { id: 'l1' } })
  })
})

describe('students/actions — createStudent / exportStudents M3 capability gate', () => {
  it('createStudent：缺 people 能力的 admin 被拒绝，没有任何学生被插入', async () => {
    await expect(createStudent({ name: '学生甲' })).rejects.toThrow('FORBIDDEN')
    const rows = await db.select().from(student).where(eq(student.tenantId, org))
    expect(rows).toEqual([])
  })

  it('createStudent：授予 people 能力后放行', async () => {
    await grant('people')
    const res = await createStudent({ name: '学生甲' })
    expect(res.ok).toBe(true)
    const rows = await db.select().from(student).where(eq(student.tenantId, org))
    expect(rows).toHaveLength(1)
  })

  it('createStudent：owner 不受约束', async () => {
    requireAuthContext.mockResolvedValue(ownerCtx)
    const res = await createStudent({ name: '学生甲' })
    expect(res.ok).toBe(true)
  })

  it('exportStudents：缺 exports 能力的 admin 被拒绝，返回具体文案', async () => {
    const res = await exportStudents()
    expect(res).toEqual({ ok: false, error: '无权导出' })
  })

  it('exportStudents：授予 exports 能力后放行', async () => {
    await grant('exports')
    const res = await exportStudents()
    expect(res.ok).toBe(true)
  })

  it('exportStudents：owner 不受约束', async () => {
    requireAuthContext.mockResolvedValue(ownerCtx)
    const res = await exportStudents()
    expect(res.ok).toBe(true)
  })
})
