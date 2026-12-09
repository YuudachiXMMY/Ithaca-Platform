import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest'
import { eq, and } from 'drizzle-orm'
import { db } from '@/db/admin'
import {
  course,
  classSection,
  student,
  enrollment,
  user,
  member,
  adminCapability,
} from '@/db/schema'
import { forTenant } from '@/db/tenant'
import { requireAuthContext, type AuthContext } from '@/auth/context'
import { seedOrg, unseedOrg } from './helpers/seed-org'

// orch-review PR#41 C1: enrollStudent/unenrollStudent are the roster-mutation surface embedded in
// /dashboard/teach/[sectionId] (StudentsPanel renders SectionRoster there), which an admin reaches
// even after the M3 'courses' admin_capability is revoked and /dashboard/courses itself 404s for
// them. Before this fix, authorizeRosterMutation only checked the org-RBAC course:['update']
// permission (which an admin role always holds) — the capability table was never consulted, so
// revoking 'courses' had no effect on this parallel path. These tests pin the fix: an admin
// WITHOUT the capability must be rejected here too, while an owner (isCapabilityGated excludes the
// 'owner' sub-role, same as every other M3 checkpoint) is unaffected.
//
// Note: since the 多教师改造 (PR#78) teacher only holds course:['read','list'] — enroll/unenroll
// (course:update) is owner/admin-only now. `teacherId` below is just the classSection.teacherId FK
// target; it never acts as the caller.

vi.mock('@/auth/context', async (importActual) => ({
  ...(await importActual<typeof import('@/auth/context')>()),
  requireAuthContext: vi.fn(),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import { enrollStudent, unenrollStudent } from '@/app/dashboard/schedule/enrollment-actions'

const asActor = (ctx: AuthContext) => vi.mocked(requireAuthContext).mockResolvedValue(ctx)

const org = 'org_enroll_act'
const ownerId = 'u_enroll_act_owner'
const teacherId = 'u_enroll_act_teacher'
const adminId = 'u_enroll_act_admin'
const ctxFor = (userId: string, role: string): AuthContext => ({
  tenantId: org,
  userId,
  role,
  isPlatformAdmin: false,
})
const ownerCtx = ctxFor(ownerId, 'owner')
const adminCtx = ctxFor(adminId, 'admin')

let sectionId: string
let studentId: string

const cleanup = async () => {
  await db.delete(enrollment).where(eq(enrollment.tenantId, org))
  await db.delete(classSection).where(eq(classSection.tenantId, org))
  await db.delete(course).where(eq(course.tenantId, org))
  await db.delete(student).where(eq(student.tenantId, org))
  await db.delete(adminCapability).where(eq(adminCapability.tenantId, org))
  await db.delete(member).where(eq(member.organizationId, org))
  await db.delete(user).where(eq(user.id, ownerId))
  await db.delete(user).where(eq(user.id, teacherId))
  await db.delete(user).where(eq(user.id, adminId))
  await unseedOrg(org)
}

describe('enrollStudent / unenrollStudent — M3 courses capability gate', () => {
  beforeEach(async () => {
    await cleanup()
    await seedOrg(org)
    const now = new Date()
    await db.insert(user).values([
      { id: ownerId, name: 'O', email: 'enroll-act-o@x.com', emailVerified: true },
      { id: teacherId, name: 'T', email: 'enroll-act-t@x.com', emailVerified: true },
      { id: adminId, name: 'A', email: 'enroll-act-a@x.com', emailVerified: true },
    ])
    await db.insert(member).values([
      { id: 'm_ea_owner', organizationId: org, userId: ownerId, role: 'owner', createdAt: now },
      {
        id: 'm_ea_teacher',
        organizationId: org,
        userId: teacherId,
        role: 'teacher',
        createdAt: now,
      },
      { id: 'm_ea_admin', organizationId: org, userId: adminId, role: 'admin', createdAt: now },
    ])
    const [c] = (await forTenant(ownerCtx).insert(course, { title: '数学' })) as { id: string }[]
    const [s] = (await forTenant(ownerCtx).insert(classSection, {
      courseId: c.id,
      teacherId,
      capacity: 10,
    })) as { id: string }[]
    sectionId = s.id
    const [st] = (await forTenant(ownerCtx).insert(student, { name: '学生甲' })) as {
      id: string
    }[]
    studentId = st.id
  })
  afterAll(cleanup)

  it('拒绝缺 courses 能力的 admin 选课 —— 修复前这条路径完全不查 admin_capability', async () => {
    asActor(adminCtx)
    await expect(enrollStudent({ studentId, sectionId })).rejects.toThrow('FORBIDDEN')
    const rows = await forTenant(adminCtx).select(
      enrollment,
      and(eq(enrollment.studentId, studentId), eq(enrollment.sectionId, sectionId)),
    )
    expect(rows).toEqual([])
  })

  it('拒绝缺 courses 能力的 admin 退课', async () => {
    // Seed an active enrollment as the owner (unaffected by the capability gate), THEN attempt to
    // drop it as the under-provisioned admin.
    asActor(ownerCtx)
    await enrollStudent({ studentId, sectionId })

    asActor(adminCtx)
    await expect(unenrollStudent({ studentId, sectionId })).rejects.toThrow('FORBIDDEN')
    const [row] = await forTenant(adminCtx).select(
      enrollment,
      and(eq(enrollment.studentId, studentId), eq(enrollment.sectionId, sectionId)),
    )
    expect(row?.status).toBe('active')
  })

  it('授予 courses 能力后,admin 选课/退课恢复正常', async () => {
    await db.insert(adminCapability).values({
      id: 'cap_ea_admin_courses',
      tenantId: org,
      userId: adminId,
      capability: 'courses',
    })
    asActor(adminCtx)
    const row = await enrollStudent({ studentId, sectionId })
    expect(row.status).toBe('active')

    const res = await unenrollStudent({ studentId, sectionId })
    expect(res.dropped).toBe(1)
  })

  it('owner 不受 M3 能力体系约束 —— 选课/退课不应被这次修复误伤(isCapabilityGated 对 owner 恒为 false)', async () => {
    asActor(ownerCtx)
    const row = await enrollStudent({ studentId, sectionId })
    expect(row.status).toBe('active')

    const res = await unenrollStudent({ studentId, sectionId })
    expect(res.dropped).toBe(1)
  })
})
