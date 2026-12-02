'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { createStudent, updateStudent, archiveStudent, type Student } from './actions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/field'

export default function StudentForm({ student }: { student?: Student }) {
  const isEdit = Boolean(student)
  const [open, setOpen] = useState(!isEdit)
  const [name, setName] = useState(student?.name ?? '')
  const [parentWechat, setParentWechat] = useState(student?.parentWechat ?? '')
  const [schoolGrade, setSchoolGrade] = useState(student?.schoolGrade ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function submit() {
    setError(null)
    startTransition(async () => {
      try {
        // B29: create/update 现在返回判别式 {ok,error}（不再抛业务/校验错误）——按 res.ok 分支。
        if (isEdit && student) {
          const res = await updateStudent(student.id, { name, parentWechat, schoolGrade })
          if (!res.ok) {
            setError(res.error)
            return
          }
        } else {
          const res = await createStudent({ name, parentWechat, schoolGrade })
          if (!res.ok) {
            setError(res.error)
            return
          }
          setName('')
          setParentWechat('')
          setSchoolGrade('')
        }
        router.refresh()
        if (isEdit) setOpen(false)
      } catch (e) {
        // requireAuthContext/requirePermission 等框架级错误仍会抛——兜底提示。
        setError(e instanceof Error ? e.message : '保存失败')
      }
    })
  }

  function archive() {
    if (!student) return
    setError(null)
    startTransition(async () => {
      try {
        const res = await archiveStudent(student.id)
        if (!res.ok) {
          setError(res.error)
          return
        }
        router.refresh()
        setOpen(false)
      } catch (e) {
        setError(e instanceof Error ? e.message : '归档失败')
      }
    })
  }

  if (isEdit && !open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        编辑
      </Button>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="border-line bg-surface flex flex-col gap-2 rounded-md border p-4 shadow-sm"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Input
          placeholder="姓名"
          aria-label="姓名"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          placeholder="家长微信"
          aria-label="家长微信"
          value={parentWechat}
          onChange={(e) => setParentWechat(e.target.value)}
        />
        <Input
          placeholder="年级"
          aria-label="年级"
          value={schoolGrade}
          onChange={(e) => setSchoolGrade(e.target.value)}
        />
      </div>
      {error && <p className="text-critical text-xs">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {isEdit ? '保存' : '添加学生'}
        </Button>
        {isEdit && (
          <>
            <Button variant="secondary" disabled={pending} onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button variant="critical" disabled={pending} onClick={archive}>
              归档
            </Button>
          </>
        )}
      </div>
    </form>
  )
}
