import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import { DateTime } from 'luxon'
import { db } from '@/db/admin'
import {
  organization,
  user,
  member,
  course,
  classSection,
  student,
  enrollment,
  lesson,
  portalLink,
} from '@/db/schema'
import { forTenant } from '@/db/tenant'
import { currentWeekWindow } from '@/app/portal/home-view'
import { APP_TIME_ZONE } from '@/lib/timezone'
import type { AuthContext } from '@/auth/context'

// Figma 路线图阶段二:门户「下载本周课表(.ics)」—— 按当前孩子筛选 + 当前显示周导出，不是 8 周~26
// 周的订阅级窗口(那是 /api/export/student/[id]/ics，员工端)。真实走 DB，只 mock
// requireAuthContext 来注入门户主体(mirrors tests/api-auth-error.test.ts 的做法:importActual 保留
// 真实 AuthError，其余用真实 forTenant/db)。
vi.mock('@/auth/context', async (importActual) => ({
  ...(await importActual<typeof import('@/auth/context')>()),
  requireAuthContext: vi.fn(),
}))
import { requireAuthContext } from '@/auth/context'
import { GET } from '@/app/api/portal/export/ics/route'

const org = 'org_portal_ics'
const parentUserId = 'parent_portal_ics'
const otherParentUserId = 'parent_portal_ics_other'
const unconsentedParentUserId = 'parent_portal_ics_unconsented'
const teacherId = 'teacher_portal_ics'

let studentId: string // linked to parentUserId, consented
let siblingStudentId: string // ALSO linked to parentUserId, consented, same section as studentId
let student2Id: string // NOT linked to parentUserId
let unconsentedStudentId: string // linked to unconsentedParentUserId, NOT consented
let otherSectionStudentId: string // ALSO linked to parentUserId, consented, in a DIFFERENT section
let sharedLessonId: string // the one this-week lesson both studentId and siblingStudentId attend
let otherSectionLessonId: string // this-week lesson only otherSectionStudentId attends

// 以运行时真实的"现在"为基准算这周的窗口，再往里面/外面各摆一节课——而不是写死某个未来日期，
// 这样测试不依赖"今天是否仍早于某个硬编码的未来日期"。
const { from: weekStart } = currentWeekWindow(new Date())
const thisWeek = (daysIntoWeek: number, hour: number) =>
  DateTime.fromJSDate(weekStart, { zone: 'utc' })
    .setZone(APP_TIME_ZONE)
    .plus({ days: daysIntoWeek, hours: hour })
    .toUTC()
    .toJSDate()
const nextWeek = (hour: number) => thisWeek(8, hour) // 第二周的第二天，确定落在窗口之外

const ctxFor = (userId: string): AuthContext => ({
  tenantId: org,
  userId,
  role: 'parent',
  isPlatformAdmin: false,
})

const req = (child?: string) =>
  new Request(`http://localhost/api/portal/export/ics${child ? `?child=${child}` : ''}`)

const cleanup = async () => {
  await db.delete(portalLink).where(eq(portalLink.tenantId, org))
  await db.delete(lesson).where(eq(lesson.tenantId, org))
  await db.delete(enrollment).where(eq(enrollment.tenantId, org))
  await db.delete(classSection).where(eq(classSection.tenantId, org))
  await db.delete(course).where(eq(course.tenantId, org))
  await db.delete(student).where(eq(student.tenantId, org))
  await db.delete(member).where(eq(member.organizationId, org))
  await db.delete(organization).where(eq(organization.id, org))
  await db
    .delete(user)
    .where(inArray(user.id, [parentUserId, otherParentUserId, unconsentedParentUserId, teacherId]))
}

describe('GET /api/portal/export/ics — Figma 路线图阶段二', () => {
  beforeAll(async () => {
    await cleanup()
    const now = new Date()
    await db.insert(organization).values({ id: org, name: 'PI', slug: 'pi-ics', createdAt: now })
    await db.insert(user).values([
      { id: parentUserId, name: 'Parent', email: 'pi-parent@t.com', emailVerified: true },
      { id: otherParentUserId, name: 'Parent2', email: 'pi-parent2@t.com', emailVerified: true },
      {
        id: unconsentedParentUserId,
        name: 'Parent3',
        email: 'pi-parent3@t.com',
        emailVerified: true,
      },
      { id: teacherId, name: 'Teacher', email: 'pi-teacher@t.com', emailVerified: true },
    ])
    await db.insert(member).values([
      { id: 'm_pi_1', organizationId: org, userId: parentUserId, role: 'parent', createdAt: now },
      {
        id: 'm_pi_2',
        organizationId: org,
        userId: otherParentUserId,
        role: 'parent',
        createdAt: now,
      },
      {
        id: 'm_pi_3',
        organizationId: org,
        userId: unconsentedParentUserId,
        role: 'parent',
        createdAt: now,
      },
      { id: 'm_pi_t', organizationId: org, userId: teacherId, role: 'owner', createdAt: now },
    ])

    const ownerCtx = ctxFor(teacherId)
    const [c] = (await forTenant(ownerCtx).insert(course, { title: '数学' })) as { id: string }[]
    const [sec] = (await forTenant(ownerCtx).insert(classSection, {
      courseId: c.id,
      teacherId,
      capacity: 5,
    })) as { id: string }[]
    // 第二个班级(钢琴),用来覆盖"两个关联孩子分属不同班"——比双胞胎同班更常见的真实场景。
    const [c2] = (await forTenant(ownerCtx).insert(course, { title: '钢琴' })) as { id: string }[]
    const [sec2] = (await forTenant(ownerCtx).insert(classSection, {
      courseId: c2.id,
      teacherId,
      capacity: 5,
    })) as { id: string }[]

    const [st] = (await forTenant(ownerCtx).insert(student, { name: '小明' })) as { id: string }[]
    studentId = st.id
    const [stSib] = (await forTenant(ownerCtx).insert(student, { name: '小华' })) as {
      id: string
    }[]
    siblingStudentId = stSib.id
    const [st2] = (await forTenant(ownerCtx).insert(student, { name: '小红' })) as { id: string }[]
    student2Id = st2.id
    const [st3] = (await forTenant(ownerCtx).insert(student, { name: '小刚' })) as { id: string }[]
    unconsentedStudentId = st3.id
    const [st4] = (await forTenant(ownerCtx).insert(student, { name: '小强' })) as { id: string }[]
    otherSectionStudentId = st4.id

    await forTenant(ownerCtx).insert(enrollment, { studentId, sectionId: sec.id, status: 'active' })
    await forTenant(ownerCtx).insert(enrollment, {
      studentId: siblingStudentId,
      sectionId: sec.id, // 与 studentId 同班——导出"全部孩子"时两人会各自解析出同一节课
      status: 'active',
    })
    await forTenant(ownerCtx).insert(enrollment, {
      studentId: student2Id,
      sectionId: sec.id,
      status: 'active',
    })
    await forTenant(ownerCtx).insert(enrollment, {
      studentId: unconsentedStudentId,
      sectionId: sec.id,
      status: 'active',
    })
    await forTenant(ownerCtx).insert(enrollment, {
      studentId: otherSectionStudentId,
      sectionId: sec2.id, // 不同班——与 studentId/siblingStudentId 没有任何共享课节
      status: 'active',
    })

    await forTenant(ownerCtx).insert(portalLink, {
      studentId,
      userId: parentUserId,
      relationship: 'parent',
      consentedAt: now,
    })
    await forTenant(ownerCtx).insert(portalLink, {
      studentId: siblingStudentId,
      userId: parentUserId, // 同一个家长关联两个孩子
      relationship: 'parent',
      consentedAt: now,
    })
    await forTenant(ownerCtx).insert(portalLink, {
      studentId: unconsentedStudentId,
      userId: unconsentedParentUserId,
      relationship: 'parent',
      consentedAt: null, // 未同意
    })
    await forTenant(ownerCtx).insert(portalLink, {
      studentId: otherSectionStudentId,
      userId: parentUserId, // 同一个家长的第三个关联孩子，但在不同班
      relationship: 'parent',
      consentedAt: now,
    })

    // 本周内的课(应出现，且 studentId/siblingStudentId 同班共享这一节) + 下周的课(不应出现，
    // 证明窗口确实只取本周)。
    const [thisWeekLesson] = (await forTenant(ownerCtx).insert(lesson, {
      sectionId: sec.id,
      teacherId,
      title: '本周数学课',
      startAt: thisWeek(1, 10),
      endAt: thisWeek(1, 11),
    })) as { id: string }[]
    sharedLessonId = thisWeekLesson.id
    await forTenant(ownerCtx).insert(lesson, {
      sectionId: sec.id,
      teacherId,
      title: '下周数学课',
      startAt: nextWeek(10),
      endAt: nextWeek(11),
    })
    const [otherSectionLesson] = (await forTenant(ownerCtx).insert(lesson, {
      sectionId: sec2.id,
      teacherId,
      title: '本周钢琴课',
      startAt: thisWeek(2, 14),
      endAt: thisWeek(2, 15),
    })) as { id: string }[]
    otherSectionLessonId = otherSectionLesson.id
  })
  afterAll(cleanup)

  it('导出当前关联孩子(未传 child)的本周课表，只含本周内的课', async () => {
    vi.mocked(requireAuthContext).mockResolvedValue(ctxFor(parentUserId))
    const res = await GET(req())
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('text/calendar')
    const body = await res.text()
    expect(body).toContain('本周数学课')
    expect(body).not.toContain('下周数学课')
  })

  it('两个孩子同班时，导出"全部孩子"只产出一条 VEVENT(同一个 UID 不能出现两次，否则日历客户端会互相覆盖)', async () => {
    vi.mocked(requireAuthContext).mockResolvedValue(ctxFor(parentUserId))
    const res = await GET(req())
    const body = await res.text()
    const uidOccurrences = body.split(`UID:${sharedLessonId}@`).length - 1
    expect(uidOccurrences).toBe(1)
    // 姓名合并进同一条标题，而不是两条不同标题、同一个 UID 的 VEVENT 互相打架——select 未排序，
    // 两个姓名谁先谁后不保证，只断言两个都在、用「、」连接、且原标题还在。
    expect(body).toMatch(/SUMMARY:小明、小华|SUMMARY:小华、小明/)
    expect(body).toContain('本周数学课')
  })

  it('两个关联孩子分属不同班时，各自标题只含本人姓名，互不串台', async () => {
    vi.mocked(requireAuthContext).mockResolvedValue(ctxFor(parentUserId))
    const res = await GET(req())
    const body = await res.text()
    // 不同班的「本周钢琴课」只应带「小强」一个人的前缀，不能被合并进「小明、小华」那一条。
    expect(body).toMatch(/SUMMARY:小强 · 本周钢琴课/)
    expect(body).not.toMatch(/SUMMARY:[^\n]*小强[^\n]*小明/)
    expect(body).not.toMatch(/SUMMARY:[^\n]*小明[^\n]*小强/)
    const uidOccurrences = body.split(`UID:${otherSectionLessonId}@`).length - 1
    expect(uidOccurrences).toBe(1)
  })

  it('child 是本人关联的孩子 → 200 并导出该孩子的课', async () => {
    vi.mocked(requireAuthContext).mockResolvedValue(ctxFor(parentUserId))
    const res = await GET(req(studentId))
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('本周数学课')
  })

  it('child 不是本人关联的孩子 → 404(不是 403，不能用来探测学生是否存在)', async () => {
    vi.mocked(requireAuthContext).mockResolvedValue(ctxFor(parentUserId))
    const res = await GET(req(student2Id))
    expect(res.status).toBe(404)
  })

  it('没有任何关联孩子 → 404', async () => {
    vi.mocked(requireAuthContext).mockResolvedValue(ctxFor(otherParentUserId))
    const res = await GET(req())
    expect(res.status).toBe(404)
  })

  it('尚未同意隐私条款 → 403(服务端同意门复检，不是仅前端拦)', async () => {
    vi.mocked(requireAuthContext).mockResolvedValue(ctxFor(unconsentedParentUserId))
    const res = await GET(req())
    expect(res.status).toBe(403)
  })
})
