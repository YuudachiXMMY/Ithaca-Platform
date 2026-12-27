'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  enrollStudent,
  unenrollStudent,
  listSectionEnrollments,
} from '../schedule/enrollment-actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'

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
  // Assistant view: course:read but not course:update → hide the search/checkbox picker, show the
  // plain enrolled-name list only (same as before — not the full candidate list, see below).
  readOnly?: boolean
  initialEnrolledIds?: string[]
}) {
  const [open, setOpen] = useState(Boolean(embedded))
  const [enrolledIds, setEnrolledIds] = useState<string[]>(initialEnrolledIds ?? [])
  const [query, setQuery] = useState('')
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
  // 搜索 + 复选框取代原先的「下拉选一个 + 点添加」：勾选即时 enrollStudent，取消勾选即时
  // unenrollStudent，不再需要一个单独的「已在读名单 + 移除按钮」区块（Figma RecordPicker 同款
  // 交互，但沿用我们原有的「每次立即调一次 Server Action」语义，没有搬它的分页/批量选择/暂存保存）。
  const filtered = useMemo(
    () => students.filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase())),
    [students, query],
  )

  function setEnrolled(studentId: string, enrolled: boolean) {
    setEnrolledIds((prev) =>
      enrolled ? [...prev, studentId] : prev.filter((id) => id !== studentId),
    )
  }

  // 真乐观更新：点击的瞬间就翻转 enrolledIds，而不是等 enrollStudent/unenrollStudent 的网络往返
  // 结束才翻转——否则 useTransition 的 pending 在同一个事件循环里同步置 true 触发重渲染，controlled
  // checkbox 会按翻转前的旧状态被强制弹回并置灰，直到请求落地才跳回正确值，看起来像点了没反应。
  // 失败时 setEnrolled 回滚，不留下和服务端不一致的勾选态。
  function toggle(studentId: string, checked: boolean) {
    setError(null)
    setEnrolled(studentId, checked)
    startTransition(async () => {
      try {
        if (checked) {
          await enrollStudent({ studentId, sectionId })
        } else {
          await unenrollStudent({ studentId, sectionId })
        }
        router.refresh()
      } catch (e) {
        setEnrolled(studentId, !checked)
        setError(e instanceof Error ? e.message : checked ? '添加失败' : '移除失败')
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
      {loaded && readOnly && (
        <>
          {enrolledIds.length === 0 && <p className="text-ink-subtle text-xs">暂无在读学生</p>}
          <ul className="flex flex-col gap-1">
            {enrolledIds.map((id) => (
              <li key={id} className="text-ink-muted text-xs">
                {nameById.get(id) ?? id}
              </li>
            ))}
          </ul>
        </>
      )}
      {loaded && !readOnly && (
        <>
          <Input
            type="search"
            aria-label="搜索学生"
            placeholder="搜索学生姓名…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul className="divide-line flex max-h-56 flex-col divide-y overflow-y-auto">
            {filtered.map((s) => {
              const checked = enrolledIds.includes(s.id)
              return (
                <li key={s.id} className="py-1">
                  <label className="flex min-h-8 cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      className="accent-brand size-4 shrink-0"
                      checked={checked}
                      disabled={pending}
                      onChange={(e) => toggle(s.id, e.target.checked)}
                    />
                    <span className="text-ink-muted">{s.name}</span>
                  </label>
                </li>
              )
            })}
            {filtered.length === 0 && <li className="text-ink-subtle py-2 text-xs">无匹配学生</li>}
          </ul>
        </>
      )}
      {error && <p className="text-critical text-xs">{error}</p>}
    </div>
  )
}
