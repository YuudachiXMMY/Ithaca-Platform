'use client'

import { useState, useTransition } from 'react'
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
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/field'
import { Badge } from '@/components/ui/badge'

// 多教师/助教 — the 班级设置 panel where an admin assigns MULTIPLE teachers/assistants to a section. A
// section-scoped teacher/assistant renders this read-only (canManage=false): they see WHO teaches the
// section but cannot add/remove. Mirrors section-roster.tsx's add-picker + list shape.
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
  const [pick, setPick] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  const assignedIds = new Set(teachers.map((t) => t.userId))
  const available = candidates.filter((c) => !assignedIds.has(c.id))

  function add() {
    if (!pick) return
    setError(null)
    startTransition(async () => {
      try {
        const res = await addSectionTeacher({ sectionId, userId: pick })
        if (!res.ok) {
          setError(res.error)
          return
        }
        setPick('')
        router.refresh()
      } catch {
        setError('添加失败，请重试')
      }
    })
  }

  function remove(userId: string) {
    setError(null)
    startTransition(async () => {
      try {
        const res = await removeSectionTeacher({ sectionId, userId })
        if (!res.ok) {
          setError(res.error)
          return
        }
        router.refresh()
      } catch {
        setError('移除失败，请重试')
      }
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <ul className="divide-line border-line divide-y rounded-md border">
        {teachers.length === 0 && (
          <li className="text-ink-subtle px-3 py-2 text-xs">
            暂无教师/助教{canManage ? '，请在下方添加。' : '。'}
          </li>
        )}
        {teachers.map((t) => (
          <li key={t.userId} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
            <span className="flex items-center gap-2">
              <span>{t.name}</span>
              {t.role && <Badge>{roleLabel(t.role)}</Badge>}
              {t.isPrimary && <Badge tone="info">主讲</Badge>}
            </span>
            {canManage && (
              <Button variant="critical" disabled={pending} onClick={() => remove(t.userId)}>
                移除
              </Button>
            )}
          </li>
        ))}
      </ul>

      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`add-teacher-${sectionId}`}>
            添加教师/助教
          </label>
          <Select
            id={`add-teacher-${sectionId}`}
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            disabled={pending || available.length === 0}
          >
            <option value="">
              {available.length === 0 ? '无可添加的教师/助教' : '选择教师/助教…'}
            </option>
            {available.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Button disabled={pending || !pick} onClick={add}>
            添加
          </Button>
        </div>
      )}

      {error && (
        <p aria-live="polite" className="text-critical text-xs">
          {error}
        </p>
      )}
    </div>
  )
}
