import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '@/db/admin'
import {
  course,
  classSection,
  student,
  enrollment,
  lesson,
  attendance,
  progressReport,
} from '@/db/schema'
import type { AuthContext } from '@/auth/context'
import { getUpcomingLessons, getAttendanceTodo, getReportDrafts } from '@/app/dashboard/home-data'
import { seedOrg, unseedOrg } from './helpers/seed-org'

// Figma 路线图阶段一「老师首页待办」的数据层。teacherA 教 A1/A2，teacherB 教 B1——B1 的任何数据都
// 不应出现在用 [sA1, sA2] 调用这些函数的结果里（即便同租户），验证函数自身的过滤，不只是上层传参正确。
const org = 'org_dash_home'
const teacherA = 'u_teacher_dh_a'
const teacherB = 'u_teacher_dh_b'

const sA1 = 's_dh_a1' // teacherA，有名单
const sA2 = 's_dh_a2' // teacherA，无名单——用于验证"没有名单的课次不计作漏录"
const sA3 = 's_dh_a3' // teacherA 的第三个班级，专用于"同时在读于另一位老师班级"场景，不碰 sA1 的名单/考勤断言
const sB1 = 's_dh_b1' // teacherB

const stu1 = 'stu_dh_1'
const stu2 = 'stu_dh_2'
const stuB = 'stu_dh_b'
const stuCo = 'stu_dh_co' // 同时在读于 A1(teacherA)与 B1(teacherB)
const stuSelfCreated = 'stu_dh_self_created' // createdBy=teacherA，无任何 enrollment（AZ3）

const ctxA: AuthContext = {
  tenantId: org,
  userId: teacherA,
  role: 'teacher',
  isPlatformAdmin: false,
}

const now = new Date('2026-06-15T12:00:00Z')
const day = (n: number) => new Date(now.getTime() + n * 24 * 60 * 60 * 1000)

const lessonUpcomingA1 = 'l_dh_upcoming_a1' // +1d，应出现，排第一
const lessonUpcomingA1b = 'l_dh_upcoming_a1b' // +3d，应出现，排第二
const lessonCanceledA1 = 'l_dh_canceled_a1' // +2d 但已取消——排除
const lessonUpcomingB1 = 'l_dh_upcoming_b1' // teacherB 的课——不应出现

const lessonPastA1Missing = 'l_dh_past_missing' // -3d，stu1 已录、stu2 未录——应出现，missingCount=1
const lessonPastA1Full = 'l_dh_past_full' // -5d，两人都已录——排除
const lessonPastA1TooOld = 'l_dh_past_too_old' // -20d，超出 14 天回溯窗口——排除
const lessonPastA2NoRoster = 'l_dh_past_no_roster' // sA2 无名单——排除
const lessonPastB1 = 'l_dh_past_b1' // teacherB 的课——不应出现

const rptStu1DraftNew = 'rpt_dh_stu1_new' // updatedAt 更近——排第一
const rptStu1DraftOld = 'rpt_dh_stu1_old' // updatedAt 更早——排第二
const rptStu2Approved = 'rpt_dh_stu2_approved' // 已定稿——排除
const rptStuBDraft = 'rpt_dh_stub_draft' // teacherB 班级学生——不应出现
const rptStu1WholeDraft = 'rpt_dh_stu1_whole' // sectionId=null 的"全程"报告草稿——应出现
const rptCoEnrolledDraft = 'rpt_dh_co_draft' // stuCo 的草稿，sectionId 挂在 B1——按名单归属仍应出现
const rptSelfCreatedDraft = 'rpt_dh_self_created' // stuSelfCreated 的草稿——AZ3：即便无 enrollment 仍应出现

const cleanup = async () => {
  await db.delete(attendance).where(eq(attendance.tenantId, org))
  await db.delete(progressReport).where(eq(progressReport.tenantId, org))
  await db.delete(enrollment).where(eq(enrollment.tenantId, org))
  await db.delete(lesson).where(eq(lesson.tenantId, org))
  await db.delete(classSection).where(eq(classSection.tenantId, org))
  await db.delete(course).where(eq(course.tenantId, org))
  await db.delete(student).where(eq(student.tenantId, org))
  await unseedOrg(org)
}

beforeAll(async () => {
  await cleanup()
  await seedOrg(org)
  await db.insert(course).values({ id: 'c_dh', tenantId: org, title: '首页待办课程' })
  await db.insert(classSection).values([
    { id: sA1, tenantId: org, courseId: 'c_dh', name: 'A1', teacherId: teacherA, capacity: 5 },
    { id: sA2, tenantId: org, courseId: 'c_dh', name: 'A2', teacherId: teacherA, capacity: 5 },
    { id: sA3, tenantId: org, courseId: 'c_dh', name: 'A3', teacherId: teacherA, capacity: 5 },
    { id: sB1, tenantId: org, courseId: 'c_dh', name: 'B1', teacherId: teacherB, capacity: 5 },
  ])
  await db.insert(student).values([
    { id: stu1, tenantId: org, name: '学生一' },
    { id: stu2, tenantId: org, name: '学生二' },
    { id: stuB, tenantId: org, name: '学生B' },
    { id: stuCo, tenantId: org, name: '学生共读' },
    { id: stuSelfCreated, tenantId: org, name: '学生自建', createdBy: teacherA },
  ])
  await db.insert(enrollment).values([
    { tenantId: org, studentId: stu1, sectionId: sA1, status: 'active' },
    { tenantId: org, studentId: stu2, sectionId: sA1, status: 'active' },
    { tenantId: org, studentId: stuB, sectionId: sB1, status: 'active' },
    // stuCo 挂在 sA3(不是 sA1)，避免改变 sA1 的名单大小从而牵连 attendance-todo 的既有断言。
    { tenantId: org, studentId: stuCo, sectionId: sA3, status: 'active' },
    { tenantId: org, studentId: stuCo, sectionId: sB1, status: 'active' },
  ])
  await db.insert(lesson).values([
    {
      id: lessonUpcomingA1,
      tenantId: org,
      sectionId: sA1,
      startAt: day(1),
      endAt: new Date(day(1).getTime() + 3600_000),
      status: 'scheduled',
    },
    {
      id: lessonUpcomingA1b,
      tenantId: org,
      sectionId: sA1,
      startAt: day(3),
      endAt: new Date(day(3).getTime() + 3600_000),
      status: 'scheduled',
    },
    {
      id: lessonCanceledA1,
      tenantId: org,
      sectionId: sA1,
      startAt: day(2),
      endAt: new Date(day(2).getTime() + 3600_000),
      status: 'canceled',
    },
    {
      id: lessonUpcomingB1,
      tenantId: org,
      sectionId: sB1,
      startAt: day(1),
      endAt: new Date(day(1).getTime() + 3600_000),
      status: 'scheduled',
    },
    {
      id: lessonPastA1Missing,
      tenantId: org,
      sectionId: sA1,
      startAt: day(-3),
      endAt: new Date(day(-3).getTime() + 3600_000),
      status: 'scheduled',
    },
    {
      id: lessonPastA1Full,
      tenantId: org,
      sectionId: sA1,
      startAt: day(-5),
      endAt: new Date(day(-5).getTime() + 3600_000),
      status: 'scheduled',
    },
    {
      id: lessonPastA1TooOld,
      tenantId: org,
      sectionId: sA1,
      startAt: day(-20),
      endAt: new Date(day(-20).getTime() + 3600_000),
      status: 'scheduled',
    },
    {
      id: lessonPastA2NoRoster,
      tenantId: org,
      sectionId: sA2,
      startAt: day(-1),
      endAt: new Date(day(-1).getTime() + 3600_000),
      status: 'scheduled',
    },
    {
      id: lessonPastB1,
      tenantId: org,
      sectionId: sB1,
      startAt: day(-1),
      endAt: new Date(day(-1).getTime() + 3600_000),
      status: 'scheduled',
    },
  ])
  await db.insert(attendance).values([
    { tenantId: org, lessonId: lessonPastA1Missing, studentId: stu1, status: 'present' },
    { tenantId: org, lessonId: lessonPastA1Full, studentId: stu1, status: 'present' },
    { tenantId: org, lessonId: lessonPastA1Full, studentId: stu2, status: 'absent' },
  ])
  await db.insert(progressReport).values([
    {
      id: rptStu1DraftNew,
      tenantId: org,
      studentId: stu1,
      sectionId: sA1,
      status: 'draft',
      rubricVersion: 'v1',
      updatedAt: day(-1),
    },
    {
      id: rptStu1DraftOld,
      tenantId: org,
      studentId: stu1,
      sectionId: sA1,
      status: 'draft',
      rubricVersion: 'v1',
      updatedAt: day(-5),
    },
    {
      id: rptStu2Approved,
      tenantId: org,
      studentId: stu2,
      sectionId: sA1,
      status: 'approved',
      rubricVersion: 'v1',
      updatedAt: day(-1),
    },
    {
      id: rptStuBDraft,
      tenantId: org,
      studentId: stuB,
      sectionId: sB1,
      status: 'draft',
      rubricVersion: 'v1',
      updatedAt: day(-1),
    },
    {
      id: rptStu1WholeDraft,
      tenantId: org,
      studentId: stu1,
      sectionId: null, // "全程"报告，不挂在任何单一班级下
      status: 'draft',
      rubricVersion: 'v1',
      updatedAt: day(-2),
    },
    {
      id: rptCoEnrolledDraft,
      tenantId: org,
      studentId: stuCo,
      sectionId: sB1, // 由另一位老师(teacherB)创建——按名单归属而非 report.sectionId，仍应对 teacherA 可见
      status: 'draft',
      rubricVersion: 'v1',
      updatedAt: day(-3),
    },
    {
      id: rptSelfCreatedDraft,
      tenantId: org,
      studentId: stuSelfCreated,
      sectionId: null, // stuSelfCreated 没有任何 enrollment，报告本身也没法挂在某个班级下
      status: 'draft',
      rubricVersion: 'v1',
      updatedAt: day(-4),
    },
  ])
})

afterAll(cleanup)

describe('getUpcomingLessons —— 未来课只含本人班级，排除取消，按开始时间升序', () => {
  it('只返回 A1 的两节未取消课次，不含取消课与 B1 的课', async () => {
    const rows = await getUpcomingLessons(ctxA, [sA1, sA2], { from: now, to: day(7) })
    expect(rows.map((r) => r.id)).toEqual([lessonUpcomingA1, lessonUpcomingA1b])
  })
})

describe('getAttendanceTodo —— 排除无名单课次、已全部录完的课次与超出回溯窗口的课次', () => {
  it('只剩一节漏录课次，且 missingCount 等于未录人数', async () => {
    const rows = await getAttendanceTodo(ctxA, [sA1, sA2], now)
    expect(rows.map((r) => r.lessonId)).toEqual([lessonPastA1Missing])
    expect(rows[0]?.missingCount).toBe(1)
  })
})

describe('getReportDrafts —— 只含本人班级在读名单（含 AZ3 自建学生）下的草稿，按最近编辑时间倒序', () => {
  it('排除已定稿报告与 B1 独占学生的草稿，按 updatedAt 倒序', async () => {
    const rows = await getReportDrafts(ctxA, [sA1, sA2])
    expect(rows.map((r) => r.reportId)).toEqual([
      rptStu1DraftNew,
      rptStu1WholeDraft,
      rptSelfCreatedDraft,
      rptStu1DraftOld,
    ])
  })
})

describe('跨教师越权', () => {
  it('teacherB 班级(B1)的课次与学生草稿不会出现在用 teacherA 自己班级 id 调用的结果里', async () => {
    const upcoming = await getUpcomingLessons(ctxA, [sA1, sA2], { from: now, to: day(7) })
    expect(upcoming.some((r) => r.sectionId === sB1)).toBe(false)

    const todo = await getAttendanceTodo(ctxA, [sA1, sA2], now)
    expect(todo.some((r) => r.sectionId === sB1)).toBe(false)

    const drafts = await getReportDrafts(ctxA, [sA1, sA2])
    expect(drafts.some((r) => r.studentId === stuB)).toBe(false)
  })

  // 函数自身的归属校验(不只是依赖调用方传对了 sectionIds):即便直接用 teacherA 的 ctx 配上
  // teacherB 的班级 id 去调,getUpcomingLessons/getAttendanceTodo 这两个按 sectionId 过滤的函数
  // 也必须各自与 sectionIdsForActor(ctx) 取交集后返回空——不能只靠 dashboard/page.tsx 这一个调用方
  // 传参正确来兜底。
  it('即便显式传入教师B的班级 id，按 sectionId 过滤的两个函数都返回空（不只信调用方传来的 sectionIds）', async () => {
    const upcoming = await getUpcomingLessons(ctxA, [sB1], { from: now, to: day(7) })
    expect(upcoming).toEqual([])

    const todo = await getAttendanceTodo(ctxA, [sB1], now)
    expect(todo).toEqual([])
  })

  // getReportDrafts 不一样:AZ3 自建学生的可见性是按 ctx.userId 判定,与传入的 sectionIds 无关——
  // 传教师B的班级 id 不会让 teacherA 看到 teacherB 的学生草稿,但 teacherA 自己创建的学生草稿
  // 仍然会出现,这不是越权,是 sectionIds 过滤本来就管不到这一支。
  it('传入教师B的班级 id 时，getReportDrafts 仍只返回 teacherA 自建学生的草稿（非越权）', async () => {
    const drafts = await getReportDrafts(ctxA, [sB1])
    expect(drafts.map((r) => r.reportId)).toEqual([rptSelfCreatedDraft])
  })
})

describe('getReportDrafts —— 按在读名单归属的既有行为（与 getSectionReports/getReportsPageData 一致）', () => {
  it('sectionId=null 的"全程"报告草稿照常出现', async () => {
    const rows = await getReportDrafts(ctxA, [sA1, sA2])
    const whole = rows.find((r) => r.reportId === rptStu1WholeDraft)
    expect(whole).toBeDefined()
  })

  it(
    '同时在读于另一位老师班级的学生，其草稿（不论哪位老师创建）仍会出现——这是既有的按名单归属' +
      '（不按 report.sectionId）行为，不是本次新引入的放宽',
    async () => {
      // stuCo 同时在读于 teacherA 的 sA3 与 teacherB 的 sB1，草稿挂在 sB1 下——传 sA3 让 stuCo 的名单归属
      // 入 scope 后，这份"别人创建的"草稿仍然出现。
      const rows = await getReportDrafts(ctxA, [sA1, sA2, sA3])
      const coTaught = rows.find((r) => r.reportId === rptCoEnrolledDraft)
      expect(coTaught).toBeDefined()
    },
  )

  it(
    'AZ3：老师自己创建但还没选课的学生，其草稿仍会出现——与 studentIdsForActor 的口径保持一致，' +
      '否则这类学生的草稿会出现在 /dashboard/reports 却在首页待办卡片里静默消失',
    async () => {
      const rows = await getReportDrafts(ctxA, [sA1, sA2])
      const selfCreated = rows.find((r) => r.reportId === rptSelfCreatedDraft)
      expect(selfCreated).toBeDefined()
      expect(selfCreated?.studentId).toBe(stuSelfCreated)
    },
  )
})
