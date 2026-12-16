'use client'

import { useState, type ReactNode } from 'react'

type Status = 'active' | 'archived'

// Figma redesign (/#teacher/classes TeacherWorkspace) 把「在读/已归档」从两段纵向堆叠的区块
// 换成了 tab 切换。胶囊样式抄的是本仓库已有的 dashboard/site/site-tabs.tsx（同一套设计系统的
// 既有写法），而不是 Figma 原版的下划线 tab —— 移植到现有系统就该穿这边的衣服。用原生
// <button> 而非 components/ui/button 的 Button：Button 的 variant 类（如 primary 的
// min-h-9/px-4/border）会和这里的胶囊尺寸类拼接——cn() 只是字符串拼接、不做 tailwind-merge
// 去重，拼接出的类谁生效取决于最终 CSS 的声明顺序而非 className 里的书写顺序，等于埋了一个
// 不确定的视觉 bug。site-tabs.tsx 同样为此绕开 Button。用 useState 而非路由，因为两个状态
// 共享同一个 /dashboard/courses 地址，没有可路由的子路径。
export function CourseStatusTabs({
  activeContent,
  archivedContent,
  archivedCount,
}: {
  activeContent: ReactNode
  archivedContent: ReactNode
  archivedCount: number
}) {
  const [status, setStatus] = useState<Status>('active')

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="课程列表" className="flex flex-wrap gap-1 text-sm">
        <button
          type="button"
          role="tab"
          aria-selected={status === 'active'}
          className={
            status === 'active'
              ? 'bg-brand min-h-8 rounded-full px-3 py-1 text-white'
              : 'text-ink-muted hover:bg-brand-50 min-h-8 rounded-full px-3 py-1'
          }
          onClick={() => setStatus('active')}
        >
          在读课程
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={status === 'archived'}
          className={
            status === 'archived'
              ? 'bg-brand min-h-8 rounded-full px-3 py-1 text-white'
              : 'text-ink-muted hover:bg-brand-50 min-h-8 rounded-full px-3 py-1'
          }
          onClick={() => setStatus('archived')}
        >
          已归档（{archivedCount}）
        </button>
      </div>
      <div role="tabpanel" hidden={status !== 'active'}>
        {activeContent}
      </div>
      <div role="tabpanel" hidden={status !== 'archived'}>
        {archivedContent}
      </div>
    </div>
  )
}
