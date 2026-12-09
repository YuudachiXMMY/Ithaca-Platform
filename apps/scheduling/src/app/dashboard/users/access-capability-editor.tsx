'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { updateAdminCapabilities } from './access-actions'
// CI fix: 这三个是纯常量/类型，特意从不带 `server-only` 的 admin-capability-labels.ts 导入——
// 这个文件是 'use client' 组件，若改回 `@/auth/admin-capabilities`（顶部有 server-only），
// 整份模块会被拖进浏览器 bundle，`next build` 会报 "Module not found: Can't resolve 'tls'"
// （server-only 不管你用到哪个具体导出，静态 import 看的是整个模块）。
import {
  ADMIN_CAPABILITIES,
  ADMIN_CAPABILITY_LABELS,
  type AdminCapability,
} from '@/auth/admin-capability-labels'
import { Button } from '@/components/ui/button'

// M3.2: 每个管理员一个勾选面板，保存时整体替换(不是增量授予/撤销)。单步保存——这里的真正安全
// 边界是 access-actions.ts 的 isSuperAdmin 检查，UI 步骤数不影响安全性，所以不照搬
// PersonForm 的两步确认，保持简单。
export function AccessCapabilityEditor({
  userId,
  initialCapabilities,
}: {
  userId: string
  initialCapabilities: AdminCapability[]
}) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<AdminCapability[]>(initialCapabilities)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  function toggle(cap: AdminCapability) {
    setSelected((cur) => (cur.includes(cap) ? cur.filter((c) => c !== cap) : [...cur, cap]))
  }

  function save() {
    setError(null)
    startTransition(async () => {
      const res = await updateAdminCapabilities(userId, selected)
      if (!res.ok) {
        setError(res.error)
        return
      }
      router.refresh()
      setOpen(false)
    })
  }

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        管理权限
      </Button>
    )
  }

  return (
    <div className="border-line bg-surface flex flex-col gap-3 rounded-md border p-4 shadow-sm">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ADMIN_CAPABILITIES.map((cap) => (
          <label
            key={cap}
            className={`flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm ${
              selected.includes(cap) ? 'border-brand bg-brand-50' : 'border-line'
            }`}
          >
            <input
              type="checkbox"
              className="mt-0.5"
              checked={selected.includes(cap)}
              onChange={() => toggle(cap)}
            />
            <span>
              <strong className="block font-medium">
                {ADMIN_CAPABILITY_LABELS[cap].title}
                {cap === 'website' && (
                  // orch-review PR#41: /dashboard/site 故意只认 ctx.isPlatformAdmin(跨租户超管
                  // 专属控制台,接进 admin_capability 反而是安全问题),这项勾选目前没有任何代码
                  // 读它。不去掉这个选项(对齐 Figma 原型),但要让超管知道勾了也不会生效，
                  // 不能让他们以为已经授权。
                  <span className="text-ink-subtle ml-1 font-normal">(暂未生效)</span>
                )}
              </strong>
              <span className="text-ink-subtle mt-0.5 block text-xs">
                {ADMIN_CAPABILITY_LABELS[cap].description}
              </span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-critical text-xs">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button disabled={pending} onClick={save}>
          {pending ? '保存中…' : '保存'}
        </Button>
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => {
            setSelected(initialCapabilities)
            setOpen(false)
          }}
        >
          取消
        </Button>
      </div>
    </div>
  )
}
