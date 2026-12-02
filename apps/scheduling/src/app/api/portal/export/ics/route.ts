import { requireAuthContext } from '@/auth/context'
import { requirePermission } from '@/auth/authorize'
import { resolveLinkedStudentIds, requireConsent } from '@/auth/portal'
import { authErrorResponse } from '@/app/api/_auth'
import { forTenant } from '@/db/tenant'
import { student } from '@/db/schema'
import { getStudentLessonsForTenant } from '@/app/dashboard/students/share-data'
import { buildIcs, type FeedLesson } from '@/lib/ical-feed'
import { currentWeekWindow } from '@/app/portal/home-view'
import { BusinessError } from '@/lib/errors'
import { env } from '@/env'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Figma 路线图阶段二:门户首页"下载日历(.ics)"——按当前孩子筛选(?child=,省略则导出全部关联孩子)
// 导出"当前显示周"(与 portal/home-view.ts 的 currentWeekDays 同一套周一起算的算法，不是员工端
// /api/export/student/[id]/ics 那种 8 周前~26 周后的订阅级窗口)。这是一次性下载，不是订阅 feed，
// 所以沿用 getStudentLessonsForTenant + buildIcs，但自己算窗口、自己做 portalLink 归属校验
// (staff 端的 actorOwnsStudent 对门户角色恒为 false，见 auth/scope.ts 的 sectionIdsForActor)。
export async function GET(req: Request) {
  try {
    const ctx = await requireAuthContext()
    requirePermission(ctx, { lesson: ['read'] })
    await requireConsent(ctx) // 服务端同意门复检:导出孩子课表前必须已同意

    const linkedIds = await resolveLinkedStudentIds(ctx)
    const child = new URL(req.url).searchParams.get('child')
    // 未知/非本人关联的 child 一律 404(不是 403)——不能被用来探测某个 studentId 是否存在。
    if (child && !linkedIds.includes(child)) return new Response('Not found', { status: 404 })
    const targetIds = child ? [child] : linkedIds
    if (targetIds.length === 0) return new Response('Not found', { status: 404 })

    const window = currentWeekWindow(new Date())
    const students = await Promise.all(
      targetIds.map(async (id) => {
        const s = await forTenant(ctx).findById(student, id)
        if (!s) return null
        return { id, name: s.name, lessons: await getStudentLessonsForTenant(ctx, id, window) }
      }),
    )
    const found = students.filter((s): s is NonNullable<typeof s> => s !== null)
    if (found.length === 0) return new Response('Not found', { status: 404 })

    // 导出多个孩子时，同一个日历里要能分清是谁的课——把孩子姓名并进标题；只导出一个孩子时标题保持
    // 原样(与员工端单学生导出一致)。两个孩子同班(比如双胞胎同选一门课)时 getStudentLessonsForTenant
    // 会各自独立返回同一节课(同一个 lesson.id)——buildIcs 的 VEVENT UID 只认 lesson.id，若不去重，
    // 两条不同标题、同一个 UID 的 VEVENT 会被日历客户端当成"对同一事件的更新"而互相覆盖，刚好让这个
    // 功能本该解决的"区分是谁的课"失效。所以先按 lesson.id 合并，把共享这节课的孩子姓名拼在一起，
    // 确保每个 lesson.id 只产出一条 VEVENT。
    const multi = found.length > 1
    const byLessonId = new Map<string, { lesson: FeedLesson; names: string[] }>()
    for (const s of found) {
      for (const l of s.lessons) {
        const existing = byLessonId.get(l.id)
        if (existing) existing.names.push(s.name)
        else byLessonId.set(l.id, { lesson: l, names: [s.name] })
      }
    }
    const lessons: FeedLesson[] = [...byLessonId.values()].map(({ lesson, names }) => ({
      ...lesson,
      title: multi ? `${names.join('、')} · ${lesson.title ?? '课节'}` : lesson.title,
    }))
    const host = new URL(env.NEXT_PUBLIC_APP_URL).host
    const name = multi ? '本周课表' : `${found[0].name} 的本周课表`
    const body = buildIcs(lessons, { host, name })

    return new Response(body, {
      status: 200,
      headers: {
        // attachment(NOT inline)——一次性下载，不是持续订阅的 feed，标题也别让客户端误以为能自动续订。
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="schedule-this-week.ics"',
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (e) {
    if (e instanceof BusinessError) return new Response(e.message, { status: 403 })
    const r = authErrorResponse(e)
    if (r) return r
    throw e
  }
}
