'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { roleLabel } from '@/auth/roles'
import {
  addSectionTeacher,
  removeSectionTeacher,
  type SectionTeacherRow,
} from './section-teacher-actions'
// Reuse the shared shape (listTeachers/listAssignableTeachers feed `candidates`) instead of a local
// duplicate, so the two can't drift. `import type` is erased at build → no server-only value crosses the
// client boundary (data.ts is 'server-only').
import type { TeacherOption } from './data'
import { Input } from '@/components/ui/field'
import { Badge } from '@/components/ui/badge'

// 多教师/助教 — the 班级设置 panel where an admin assigns MULTIPLE teachers/assistants to a section. A
// section-scoped teacher/assistant renders this read-only (canManage=false, candidates=[]): they see WHO
// teaches the section but cannot add/remove. Mirrors section-roster.tsx's search + checkbox picker.
export default function SectionTeachersPanel({
  sectionId,
  teachers,
  candidates,
  canManage,
}: {
  sectionId: string
  teachers: SectionTeacherRow[]
  candidates: TeacherOption[]
  canManage: boolean
}) {
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  // 勾选态是本地乐观态（种子来自 teachers prop），不是纯从 props 派生——否则每次点击都要等
  // addSectionTeacher/removeSectionTeacher 的网络往返落地才翻转（见 toggle 内的乐观更新注释），
  // 并且会在 router.refresh() 回来之前被 controlled input 按旧 props 弹回未勾选，和「勾选即时
  // 添加」的要求矛盾（section-roster.tsx 的 enrolledIds 是同一个写法，这里保持两个选择器手感一致）。
  const [assignedIds, setAssignedIds] = useState<Set<string>>(
    () => new Set(teachers.map((t) => t.userId)),
  )
  // 候选行是 teachers ∪ candidates 的并集（按 id 去重，teachers 的角色/主讲信息优先），而不是按
  // assignedIds 过滤——否则刚乐观勾选的候选人会因为还不在 teachers 里而从列表消失，刚取消勾选的
  // 在读教师也会因为仍在 teachers 里而重复出现。
  const rows = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; role?: string; isPrimary: boolean }>()
    for (const c of candidates) byId.set(c.id, { id: c.id, name: c.name, isPrimary: false })
    for (const t of teachers) {
      byId.set(t.userId, { id: t.userId, name: t.name, role: t.role, isPrimary: t.isPrimary })
    }
    return [...byId.values()]
  }, [teachers, candidates])
  const filtered = useMemo(
    () => rows.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase())),
    [rows, query],
  )

  function setAssigned(userId: string, assigned: boolean) {
    setAssignedIds((prev) => {
      const next = new Set(prev)
      if (assigned) next.add(userId)
      else next.delete(userId)
      return next
    })
  }

  // 真乐观更新：点击的瞬间就翻转 assignedIds，而不是等 addSectionTeacher/removeSectionTeacher 的
  // 网络往返结束才翻转——否则 useTransition 的 pending 在同一个事件循环里同步置 true 触发重渲染，
  // controlled checkbox 会按翻转前的旧状态被强制弹回并置灰，直到请求落地才跳回正确值，看起来像点了
  // 没反应。业务失败（res.ok===false）或网络失败都会 setAssigned 回滚。
  function toggle(userId: string, checked: boolean) {
    setError(null)
    setAssigned(userId, checked)
    startTransition(async () => {
      try {
        const res = checked
          ? await addSectionTeacher({ sectionId, userId })
          : await removeSectionTeacher({ sectionId, userId })
        if (!res.ok) {
          setAssigned(userId, !checked)
          setError(res.error)
          return
        }
        router.refresh()
      } catch {
        setAssigned(userId, !checked)
        setError(checked ? '添加失败，请重试' : '移除失败，请重试')
      }
    })
  }

  if (!canManage) {
    return (
      <div className="flex flex-col gap-2">
        <ul className="divide-line border-line divide-y rounded-md border">
          {teachers.length === 0 && (
            <li className="text-ink-subtle px-3 py-2 text-xs">暂无教师/助教。</li>
          )}
          {teachers.map((t) => (
            <li key={t.userId} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span>{t.name}</span>
              {t.role && <Badge>{roleLabel(t.role)}</Badge>}
              {t.isPrimary && <Badge tone="info">主讲</Badge>}
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <Input
        type="search"
        aria-label="搜索教师/助教"
        placeholder="搜索教师/助教姓名…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className="divide-line border-line divide-y rounded-md border">
        {filtered.map((r) => (
          <li key={r.id} className="px-3 py-2 text-sm">
            <label className="flex min-h-8 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="accent-brand size-4 shrink-0"
                checked={assignedIds.has(r.id)}
                disabled={pending}
                onChange={(e) => toggle(r.id, e.target.checked)}
              />
              <span className="flex flex-1 flex-wrap items-center gap-2">
                <span>{r.name}</span>
                {r.role && <Badge>{roleLabel(r.role)}</Badge>}
                {r.isPrimary && <Badge tone="info">主讲</Badge>}
              </span>
            </label>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="text-ink-subtle px-3 py-2 text-xs">无匹配教师/助教</li>
        )}
      </ul>

      {error && (
        <p aria-live="polite" className="text-critical text-xs">
          {error}
        </p>
      )}
    </div>
  )
}
