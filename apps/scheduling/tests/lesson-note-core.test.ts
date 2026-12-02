import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '@/db/admin'
import {
  organization,
  member,
  user,
  course,
  classSection,
  lesson,
  note,
  student,
  enrollment,
  portalLink,
  notification,
} from '@/db/schema'
import { forTenant } from '@/db/tenant'
import { upsertSharedNoteCore } from '@/lib/lesson-note-core'
import { getSectionLessonNotes } from '@/app/dashboard/teach/[sectionId]/data'
import type { AuthContext } from '@/auth/context'

// T3 —— 教师端「对外开放」开关：upsertSharedNoteCore 是可测核心（会话由 'use server' 包装层校验）。
// 覆盖 insert → update 同一行 + 落 visibility；并验证 getSectionLessonNotes 回读 summary 的可见性。
const org = 'org_lncore'
const userId = 'user_lncore'
const parentUserId = 'parent_lncore'
const at = (h: number) => new Date(Date.UTC(2026, 2, 11, h))
const ctx: AuthContext = { tenantId: org, userId, role: 'owner', isPlatformAdmin: false }

let sectionId: string
let l1: string
let studentId: string

const cleanup = async () => {
  await db.delete(notification).where(eq(notification.tenantId, org))
  await db.delete(note).where(eq(note.tenantId, org))
  await db.delete(portalLink).where(eq(portalLink.tenantId, org))
  await db.delete(enrollment).where(eq(enrollment.tenantId, org))
  await db.delete(lesson).where(eq(lesson.tenantId, org))
  await db.delete(classSection).where(eq(classSection.tenantId, org))
  await db.delete(course).where(eq(course.tenantId, org))
  await db.delete(student).where(eq(student.tenantId, org))
  await db.delete(member).where(eq(member.organizationId, org))
  await db.delete(organization).where(eq(organization.id, org))
  await db.delete(user).where(inArray(user.id, [userId, parentUserId]))
}

describe('upsertSharedNoteCore —— 落库 visibility + getSectionLessonNotes 回读', () => {
  beforeAll(async () => {
    await cleanup()
    const now = new Date()
    await db.insert(organization).values({ id: org, name: 'LN', slug: 'ln-core', createdAt: now })
    await db.insert(user).values([
      { id: userId, name: 'T', email: 'ln@t.com', emailVerified: true },
      { id: parentUserId, name: 'P', email: 'ln-parent@t.com', emailVerified: true },
    ])
    await db
      .insert(member)
      .values({ id: 'm_lncore', organizationId: org, userId, role: 'owner', createdAt: now })
    const [c] = (await forTenant(ctx).insert(course, { title: '物理' })) as { id: string }[]
    const [sec] = (await forTenant(ctx).insert(classSection, {
      courseId: c.id,
      teacherId: userId,
      capacity: 2,
    })) as { id: string }[]
    sectionId = sec.id
    const [le] = (await forTenant(ctx).insert(lesson, {
      sectionId,
      teacherId: userId,
      startAt: at(10),
      endAt: at(11),
    })) as { id: string }[]
    l1 = le.id
    const [st] = (await forTenant(ctx).insert(student, { name: '小明' })) as { id: string }[]
    studentId = st.id
    await forTenant(ctx).insert(enrollment, { studentId, sectionId, status: 'active' })
    await forTenant(ctx).insert(portalLink, {
      studentId,
      userId: parentUserId,
      relationship: 'parent',
    })
  })
  afterAll(cleanup)

  const sharedRows = async () =>
    (await forTenant(ctx).select(
      note,
      and(eq(note.lessonId, l1), isNull(note.studentId)),
    )) as (typeof note.$inferSelect)[]

  it('首次写入建行，默认 visibility=internal', async () => {
    const row = await upsertSharedNoteCore(ctx, { lessonId: l1, body: '第一版笔记' })
    expect(row.body).toBe('第一版笔记')
    expect(row.visibility).toBe('internal')
    expect((await sharedRows()).length).toBe(1)
  })

  it('再次写入同一课节 → update 同一行（不新增），并可切到 shared', async () => {
    const row = await upsertSharedNoteCore(ctx, {
      lessonId: l1,
      body: '# 标题\n\n质能方程 $E=mc^2$',
      visibility: 'shared',
    })
    expect(row.body).toContain('E=mc^2')
    expect(row.visibility).toBe('shared')
    expect((await sharedRows()).length).toBe(1) // 原地更新，未追加
  })

  it('省略 visibility 时保留已有可见性（不误降级为 internal）', async () => {
    const row = await upsertSharedNoteCore(ctx, { lessonId: l1, body: '仅改正文' })
    expect(row.visibility).toBe('shared') // 仍是上一步设置的 shared
  })

  it('getSectionLessonNotes 回读 summary 的 visibility', async () => {
    const m = await getSectionLessonNotes(ctx, [l1])
    expect(m[l1].summary).toBe('仅改正文')
    expect(m[l1].summaryVisibility).toBe('shared')
  })

  it('无共享笔记的课节 summaryVisibility 缺省为 shared（新笔记「对外开放」默认勾选）', async () => {
    const [le2] = (await forTenant(ctx).insert(lesson, {
      sectionId,
      teacherId: userId,
      startAt: at(12),
      endAt: at(13),
    })) as { id: string }[]
    const m = await getSectionLessonNotes(ctx, [le2.id])
    expect(m[le2.id].summary).toBe('')
    // 无笔记时缺省 shared —— 只是勾选框的 UI 种子，门户仅暴露真实存在且 visibility='shared' 的笔记行，
    // 因此不会泄露任何内容；教师保存前可取消勾选。已存在的 internal 笔记仍回显 internal（见上一用例）。
    expect(m[le2.id].summaryVisibility).toBe('shared')
  })
})

describe('upsertSharedNoteCore —— Figma 路线图阶段二:internal→shared 转换时通知家长/学生', () => {
  beforeAll(async () => {
    await cleanup()
    const now = new Date()
    await db.insert(organization).values({ id: org, name: 'LN', slug: 'ln-core', createdAt: now })
    await db.insert(user).values([
      { id: userId, name: 'T', email: 'ln@t.com', emailVerified: true },
      { id: parentUserId, name: 'P', email: 'ln-parent@t.com', emailVerified: true },
    ])
    await db
      .insert(member)
      .values({ id: 'm_lncore', organizationId: org, userId, role: 'owner', createdAt: now })
    const [c] = (await forTenant(ctx).insert(course, { title: '物理' })) as { id: string }[]
    const [sec] = (await forTenant(ctx).insert(classSection, {
      courseId: c.id,
      teacherId: userId,
      capacity: 2,
    })) as { id: string }[]
    sectionId = sec.id
    const [le] = (await forTenant(ctx).insert(lesson, {
      sectionId,
      teacherId: userId,
      startAt: at(10),
      endAt: at(11),
    })) as { id: string }[]
    l1 = le.id
    const [st] = (await forTenant(ctx).insert(student, { name: '小明' })) as { id: string }[]
    studentId = st.id
    await forTenant(ctx).insert(enrollment, { studentId, sectionId, status: 'active' })
    await forTenant(ctx).insert(portalLink, {
      studentId,
      userId: parentUserId,
      relationship: 'parent',
    })
  })
  afterAll(cleanup)

  const notifications = async () =>
    (await forTenant(ctx).select(
      notification,
      and(eq(notification.userId, parentUserId), eq(notification.type, 'note_shared')),
    )) as (typeof notification.$inferSelect)[]

  it('首次建行且直接 visibility=shared → 通知在读学生的家长，dedupeKey=note:lessonId:studentId:userId', async () => {
    await upsertSharedNoteCore(ctx, { lessonId: l1, body: '笔记', visibility: 'shared' })
    const rows = await notifications()
    expect(rows.length).toBe(1)
    expect(rows[0].studentId).toBe(studentId)
    expect(rows[0].lessonId).toBe(l1)
    expect(rows[0].dedupeKey).toBe(`note:${l1}:${studentId}:${parentUserId}`)
  })

  it('已是 shared 状态下的常规编辑不重复提醒', async () => {
    await upsertSharedNoteCore(ctx, { lessonId: l1, body: '改了正文，仍是 shared' })
    expect((await notifications()).length).toBe(1) // 没有新增
  })

  it('shared→internal→再切回 shared：dedupeKey 命中同一个 key，也不重复提醒', async () => {
    await upsertSharedNoteCore(ctx, { lessonId: l1, body: '收回', visibility: 'internal' })
    expect((await notifications()).length).toBe(1) // 收回不触发通知
    await upsertSharedNoteCore(ctx, { lessonId: l1, body: '再次公开', visibility: 'shared' })
    expect((await notifications()).length).toBe(1) // 第二次转换撞上同一个 dedupeKey，不新增
  })
})

describe('upsertSharedNoteCore —— 回归:同一个学生关联两个门户账号时，两边都要收到通知', () => {
  const parentUserId2 = 'parent_lncore_2'

  beforeAll(async () => {
    await cleanup()
    await db.delete(user).where(eq(user.id, parentUserId2))
    const now = new Date()
    await db.insert(organization).values({ id: org, name: 'LN', slug: 'ln-core', createdAt: now })
    await db.insert(user).values([
      { id: userId, name: 'T', email: 'ln@t.com', emailVerified: true },
      { id: parentUserId, name: 'P', email: 'ln-parent@t.com', emailVerified: true },
      { id: parentUserId2, name: 'P2', email: 'ln-parent2@t.com', emailVerified: true },
    ])
    await db
      .insert(member)
      .values({ id: 'm_lncore', organizationId: org, userId, role: 'owner', createdAt: now })
    const [c] = (await forTenant(ctx).insert(course, { title: '物理' })) as { id: string }[]
    const [sec] = (await forTenant(ctx).insert(classSection, {
      courseId: c.id,
      teacherId: userId,
      capacity: 2,
    })) as { id: string }[]
    sectionId = sec.id
    const [le] = (await forTenant(ctx).insert(lesson, {
      sectionId,
      teacherId: userId,
      startAt: at(10),
      endAt: at(11),
    })) as { id: string }[]
    l1 = le.id
    const [st] = (await forTenant(ctx).insert(student, { name: '小明' })) as { id: string }[]
    studentId = st.id
    await forTenant(ctx).insert(enrollment, { studentId, sectionId, status: 'active' })
    // 同一个孩子关联两个门户账号(如父母双方各自开通家长号)—— portalLink 的唯一约束是
    // (tenant, student, user) 三元组，这是合法场景。
    await forTenant(ctx).insert(portalLink, {
      studentId,
      userId: parentUserId,
      relationship: 'parent',
    })
    await forTenant(ctx).insert(portalLink, {
      studentId,
      userId: parentUserId2,
      relationship: 'parent',
    })
  })
  afterAll(async () => {
    await cleanup()
    await db.delete(user).where(eq(user.id, parentUserId2))
  })

  it('两个关联账号都收到 note_shared 通知，dedupeKey 各自独立(含 userId)', async () => {
    await upsertSharedNoteCore(ctx, { lessonId: l1, body: '笔记', visibility: 'shared' })
    const rows = (await forTenant(ctx).select(
      notification,
      and(eq(notification.lessonId, l1), eq(notification.type, 'note_shared')),
    )) as (typeof notification.$inferSelect)[]
    expect(rows.map((r) => r.userId).sort()).toEqual([parentUserId, parentUserId2].sort())
    expect(new Set(rows.map((r) => r.dedupeKey)).size).toBe(2) // 两条 dedupeKey 互不相同
  })
})
