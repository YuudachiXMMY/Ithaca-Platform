'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { createStudent } from '../students/actions'
import { createPortalUser } from './user-actions'
import { createStaffUser } from './staff-actions'
import { addSectionTeacher } from '../courses/section-teacher-actions'
import { MIN_PASSWORD_LENGTH } from '@/auth/password-policy'
import { Button } from '@/components/ui/button'
import { Input, Select, Label } from '@/components/ui/field'

export type SectionOption = { value: string; label: string }

export type PersonRole = 'student' | 'parent' | 'teacher' | 'assistant'

const ROLE_LABEL: Record<PersonRole, string> = {
  student: '学生',
  parent: '家长',
  teacher: '教师',
  assistant: '助教',
}

// M1: 统一的「添加人员」弹窗 —— 替换掉学生/家长/教师三个 tab 各自独立的新建表单
// (StudentForm/UserForm/StaffForm 的创建分支)，镜像 Figma PersonForm 的「角色选择器 + 两步
// 填写确认」结构。范围边界(有意不做的事，见 commit message)：
//   - 只接管「新建」。编辑已有账号、关联学生、开通学生登录、备注等仍走各 tab 现有的行内控件
//     (AccountInfoForm / LinkControl / PortalAccountForm / AccountNotes 等)，未改动。
//   - 不接「管理员」角色 —— Figma 把管理员创建放进独立的 Access 页，这里不提供该选项
//     (管理员 tab 继续用自己的 StaffForm，等 M3.4 落地 Access 页再搬)。
//   - 不在弹窗内嵌「关联学生」/「开通登录」子步骤 —— 新建后用已有的行内入口完成，降低这一步的
//     改动面和出错面。
export default function PersonForm({
  defaultRole,
  roleOptions,
  sectionOptions = [],
}: {
  defaultRole: PersonRole
  // 每个 tab 只提供跟自己相关的角色(学生 tab 只给 student,家长 tab 只给 parent,教师 tab 给
  // teacher+assistant)——不像 Figma 那样所有角色挤在一个全局按钮里，避免在"学生" tab 底下冒出
  // "添加家长"这种跟当前上下文不符的选项。单元素数组时下面会隐藏角色选择器，直接固定该角色。
  roleOptions: PersonRole[]
  // M2: teacher/assistant 分支的「分配班级」勾选项，由教师 tab 传入(课程模块现有的
  // listCourses/listSections)。其它角色不传，勾选区就不渲染。
  sectionOptions?: SectionOption[]
}) {
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState<PersonRole>(defaultRole)
  const [step, setStep] = useState<'details' | 'review' | 'done'>('details')
  const [name, setName] = useState('')
  const [schoolGrade, setSchoolGrade] = useState('')
  const [parentWechat, setParentWechat] = useState('')
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [sectionIds, setSectionIds] = useState<string[]>([])
  // createPortalUser 的 created=false 表示命中了机构内已存在的邮箱——幂等复用该账号，表单里
  // 填的新密码被忽略，必须用单独的"复用"文案区分展示，不能一律说"已新建"，否则运营会把一个
  // 从未生效的密码转交家长。只有 parent 分支会写入非 null 以外的 created:false；staff/student
  // 的创建函数本身不支持"邮箱已存在则复用"语义，所以恒为 created:true。用单一结果对象而不是
  // 两个可独立遗漏的 state，这样 step==='done' 时渲染只认 doneResult，缺失时不会误显示成功文案。
  const [doneResult, setDoneResult] = useState<{ email: string; created: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function resetAndClose() {
    setName('')
    setSchoolGrade('')
    setParentWechat('')
    setLoginId('')
    setPassword('')
    setSectionIds([])
    setStep('details')
    setDoneResult(null)
    setOpen(false)
  }

  function toggleSection(id: string) {
    setSectionIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  }

  function next(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('请填写姓名')
      return
    }
    if (role !== 'student' && password.length < MIN_PASSWORD_LENGTH) {
      setError(`密码至少 ${MIN_PASSWORD_LENGTH} 位`)
      return
    }
    if ((role === 'teacher' || role === 'assistant') && !loginId.trim()) {
      setError('请填写登录邮箱')
      return
    }
    setStep('review')
  }

  function submit() {
    setError(null)
    startTransition(async () => {
      try {
        if (role === 'student') {
          const res = await createStudent({ name: name.trim(), parentWechat, schoolGrade })
          if (!res.ok) {
            setError(res.error)
            setStep('details')
            return
          }
          router.refresh()
          resetAndClose()
          return
        }
        if (role === 'parent') {
          const res = await createPortalUser({
            name: name.trim(),
            kind: 'parent',
            loginId: loginId.trim() || undefined,
            password,
          })
          if (!res.ok) {
            setError(res.error)
            setStep('details')
            return
          }
          router.refresh()
          setDoneResult({ email: res.email, created: res.created })
          setStep('done')
          return
        }
        const res = await createStaffUser({
          name: name.trim(),
          email: loginId.trim(),
          password,
          role,
        })
        if (!res.ok) {
          setError(res.error)
          setStep('details')
          return
        }
        // 分配班级是新建之后的附加步骤，按最佳努力处理：某个班级分配失败不回滚账号本身的创建——
        // 账号已经建好，教师/助教可以之后在班级设置里手动补上，不应该因为这一步失败就让整个
        // "添加人员"看起来没成功。
        if (sectionIds.length > 0) {
          await Promise.all(
            sectionIds.map((sectionId) => addSectionTeacher({ sectionId, userId: res.userId })),
          )
        }
        router.refresh()
        setDoneResult({ email: loginId.trim(), created: true })
        setStep('done')
      } catch (e) {
        // requireAuthContext/requirePermission/requireAdminCapability 等框架级检查仍会 throw——
        // 不补这层兜底的话，权限在填表过程中被收回时，整段 submit 会变成无人处理的 promise
        // rejection，用户只会看到按钮恢复可点、却没有任何提示（镜像 student-form.tsx 的写法）。
        setError(e instanceof Error ? e.message : '保存失败')
        setStep('details')
      }
    })
  }

  if (!open) {
    return (
      <Button variant="secondary" className="self-start" onClick={() => setOpen(true)}>
        添加人员
      </Button>
    )
  }

  return (
    <div className="border-line bg-surface flex flex-col gap-3 rounded-md border p-4 shadow-sm">
      <p className="text-ink-subtle font-mono text-xs tracking-wide">
        {step === 'review' ? '第 2 步 · 确认信息' : '第 1 步 · 填写信息'}
      </p>

      {step === 'details' && (
        <form onSubmit={next} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {roleOptions.length > 1 && (
              <Label className="flex flex-col gap-1">
                角色
                <Select value={role} onChange={(e) => setRole(e.target.value as PersonRole)}>
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </Select>
              </Label>
            )}
            <Input
              placeholder="姓名"
              aria-label="姓名"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {role === 'student' ? (
              <>
                <Input
                  placeholder="年级（选填）"
                  aria-label="年级"
                  value={schoolGrade}
                  onChange={(e) => setSchoolGrade(e.target.value)}
                />
                <Input
                  placeholder="家长微信（选填）"
                  aria-label="家长微信"
                  value={parentWechat}
                  onChange={(e) => setParentWechat(e.target.value)}
                />
              </>
            ) : (
              <>
                <Input
                  placeholder={role === 'parent' ? '登录邮箱（选填，留空自动生成）' : '登录邮箱'}
                  aria-label="登录邮箱"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                />
                <Input
                  type="password"
                  placeholder={`密码（至少 ${MIN_PASSWORD_LENGTH} 位）`}
                  aria-label="密码"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </>
            )}
          </div>
          {(role === 'teacher' || role === 'assistant') && sectionOptions.length > 0 && (
            <div>
              <p className="text-ink-muted mb-1.5 text-xs">分配班级（选填）</p>
              <div className="divide-line border-line flex max-h-40 flex-col divide-y overflow-y-auto rounded-md border">
                {sectionOptions.map((opt) => (
                  <label key={opt.value} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      checked={sectionIds.includes(opt.value)}
                      onChange={() => toggleSection(opt.value)}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="text-critical text-xs">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit">下一步</Button>
            <Button variant="secondary" onClick={resetAndClose}>
              取消
            </Button>
          </div>
        </form>
      )}

      {step === 'review' && (
        <div className="flex flex-col gap-3">
          <dl className="divide-line border-line divide-y rounded-md border text-sm">
            {[
              ['角色', ROLE_LABEL[role]],
              ['姓名', name.trim()],
              ...(role === 'student'
                ? [
                    ['年级', schoolGrade || '未填写'],
                    ['家长微信', parentWechat || '未填写'],
                  ]
                : [['登录邮箱', loginId.trim() || '（留空自动生成）']]),
              ...((role === 'teacher' || role === 'assistant') && sectionIds.length > 0
                ? [
                    [
                      '分配班级',
                      sectionOptions
                        .filter((o) => sectionIds.includes(o.value))
                        .map((o) => o.label)
                        .join('、'),
                    ],
                  ]
                : []),
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 px-3 py-2">
                <span className="text-ink-muted">{k}</span>
                <span className="font-medium">{v}</span>
              </div>
            ))}
          </dl>
          {error && (
            <p role="alert" className="text-critical text-xs">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="button" disabled={pending} onClick={submit}>
              {pending ? '提交中…' : '确认添加'}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => setStep('details')}>
              返回修改
            </Button>
          </div>
        </div>
      )}

      {step === 'done' && doneResult && (
        <div className="flex flex-col gap-3">
          {doneResult.created ? (
            <p aria-live="polite" className="text-success text-sm">
              已新建账号！登录邮箱：<span className="font-mono">{doneResult.email}</span>
              （请连同密码转交{role === 'parent' ? '家长' : '本人'}）
            </p>
          ) : (
            // created=false：这个邮箱是本机构已有账号，没有新建，刚填的密码被忽略——
            // 绝不能说"已新建"或暗示密码已生效，否则运营会把一个从未生效的密码转交家长。
            <p aria-live="polite" className="text-warning text-sm">
              该邮箱已是本机构账号，<span className="font-medium">未新建、密码未修改</span>
              。登录邮箱：<span className="font-mono">{doneResult.email}</span>
              ；如需关联到学生，请用家长列表里的「关联学生…」。
            </p>
          )}
          <Button variant="secondary" className="self-start" onClick={resetAndClose}>
            完成
          </Button>
        </div>
      )}
    </div>
  )
}
