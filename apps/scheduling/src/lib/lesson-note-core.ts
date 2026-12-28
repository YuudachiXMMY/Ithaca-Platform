import 'server-only'
import * as Sentry from '@sentry/nextjs'
import { and, eq, isNull } from 'drizzle-orm'
import { forTenant } from '@/db/tenant'
import { note, lesson } from '@/db/schema'
import type { AuthContext } from '@/auth/context'
import { notifyNoteSharedCore } from '@/lib/notification-core'

export interface SharedNoteInput {
  lessonId: string
  body: string
  visibility?: 'internal' | 'shared'
}

// 共享课节笔记（studentId = null）的 upsert 核心——由 'use server' 动作（web）与测试共同复用（镜像
// upsertLessonStudentGradeCore / report-core）。会话 / 权限 / 课节所有权由包装层校验；此处只经
// forTenant(ctx) 落库。note 表无 (lesson) 唯一约束，故 select-then-write。
//
// visibility 省略时保留已有可见性（新建则默认 internal）——仅改正文时不得把教师此前设置的「对外开放」
// 误降级为 internal（T3 回归）。传入时才更新可见性。
export async function upsertSharedNoteCore(
  ctx: AuthContext,
  data: SharedNoteInput,
): Promise<typeof note.$inferSelect> {
  const existing = await forTenant(ctx).select(
    note,
    and(eq(note.lessonId, data.lessonId), isNull(note.studentId)),
  )
  const wasShared = existing[0]?.visibility === 'shared'
  let row: typeof note.$inferSelect
  if (existing[0]) {
    const [updated] = await forTenant(ctx).update(note, existing[0].id, {
      body: data.body,
      authorId: ctx.userId,
      ...(data.visibility ? { visibility: data.visibility } : {}),
    })
    row = updated
  } else {
    const [inserted] = await forTenant(ctx).insert(note, {
      lessonId: data.lessonId,
      authorId: ctx.userId,
      body: data.body,
      visibility: data.visibility ?? 'internal',
    })
    row = inserted
  }

  // Figma 路线图阶段二：只在 internal→shared 这次真实转换时通知家长/学生——常规编辑(body 变了但
  // 已经是 shared,或主动收回成 internal)都不应重复/误发提醒。通知失败不得回滚已经落库的笔记写入。
  if (!wasShared && row.visibility === 'shared') {
    try {
      const lessonRow = await forTenant(ctx).findById(lesson, data.lessonId)
      if (lessonRow) await notifyNoteSharedCore(ctx, lessonRow)
    } catch (e) {
      Sentry.captureException(e)
      console.error('notify note shared failed', e)
    }
  }
  return row
}
