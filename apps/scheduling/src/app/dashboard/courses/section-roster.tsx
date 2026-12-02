'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  enrollStudent,
  unenrollStudent,
  listSectionEnrollments,
} from '../schedule/enrollment-actions'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/field'

interface StudentOption {
  id: string
  name: string
}

export default function SectionRoster({
  sectionId,
  capacity,
  students,
  embedded = false,
  readOnly = false,
  initialEnrolledIds,
}: {
  sectionId: string
  capacity: number
  students: StudentOption[]
  // Workspace 学生 tab: render always-open (no 管理学生 toggle), and seed the roster from the
  // Server Component so there's no client useEffect fetch / loading flash.
  embedded?: boolean
  // Assistant view: course:read but not course:update → hide add/remove, show the list only.
  readOnly?: boolean
  initialEnrolledIds?: string[]
}) {
  const [open, setOpen] = useState(Boolean(embedded))
  const [enrolledIds, setEnrolledIds] = useState<string[]>(initialEnrolledIds ?? [])
  const [pick, setPick] = useState('')
  const [loaded, setLoaded] = useState(Boolean(initialEnrolledIds))
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  useEffect(() => {
    // SC-seeded (embedded) rosters skip the client fetch entirely.
    if (!open || initialEnrolledIds) return
    let active = true
    listSectionEnrollments(sectionId)
      .then((rows) => {
        if (!active) return
        setEnrolledIds(rows.map((r) => r.studentId))
        setLoaded(true)
      })
      .catch((e) => {
        // F10: a rejected loader (expired session, transient failure) must not leave the roster panel
        // stuck in its unloaded state with no feedback — surface the error.
        if (!active) return
        setLoaded(true)
        setError(e instanceof Error ? e.message : '加载失败')
      })
    return () => {
      active = false
    }
  }, [open, sectionId, initialEnrolledIds])

  const nameById = new Map(students.map((s) => [s.id, s.name]))
  const available = students.filter((s) => !enrolledIds.includes(s.id))

  function add() {
    if (!pick) return
    setError(null)
    startTransition(async () => {
      try {
        await enrollStudent({ studentId: pick, sectionId })
        setEnrolledIds((prev) => [...prev, pick])
        setPick('')
        router.refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : '添加失败')
      }
    })
  }

  function remove(studentId: string) {
    setError(null)
    startTransition(async () => {
      try {
        await unenrollStudent({ studentId, sectionId })
        setEnrolledIds((prev) => prev.filter((id) => id !== studentId))
        router.refresh()
      } catch (e) {
        setError(e instanceof Error ? e.message : '移除失败')
      }
    })
  }

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        管理学生
      </Button>
    )
  }

  return (
    <div className="border-line bg-page mt-1 flex w-full flex-col gap-2 rounded-md border p-3 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-ink-muted text-xs font-medium tabular-nums">
          在读学生 {enrolledIds.length}/{capacity}
        </span>
        {!embedded && (
          <button
            type="button"
            className="text-ink-subtle hover:text-ink text-xs"
            onClick={() => setOpen(false)}
          >
            收起
          </button>
        )}
      </div>
      {!loaded && <p className="text-ink-subtle text-xs">加载中…</p>}
      {loaded && enrolledIds.length === 0 && (
        <p className="text-ink-subtle text-xs">暂无在读学生</p>
      )}
      <ul className="flex flex-col gap-1">
        {enrolledIds.map((id) => (
          <li key={id} className="text-ink-muted flex items-center justify-between text-xs">
            <span>{nameById.get(id) ?? id}</span>
            {!readOnly && (
              <Button variant="critical" disabled={pending} onClick={() => remove(id)}>
                移除
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <div className="flex gap-2">
          <Select
            aria-label="选择学生"
            className="flex-1"
            value={pick}
            onChange={(e) => setPick(e.target.value)}
          >
            <option value="">选择学生…</option>
            {available.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Button disabled={pending || !pick} onClick={add}>
            添加
          </Button>
        </div>
      )}
      {error && <p className="text-critical text-xs">{error}</p>}
    </div>
  )
}
