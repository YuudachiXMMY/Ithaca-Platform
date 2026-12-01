import type { LucideIcon } from 'lucide-react'

export type NavEntry = {
  href: string
  label: string
  icon: LucideIcon
  /** 'prefix' 用于有子路由的入口(如 /dashboard/users/[id]);默认 'exact'。 */
  activeMatch?: 'exact' | 'prefix'
  count?: number
  /** 次要入口的弱化视觉(对应现有 nav-links.tsx 里"课程/报告"相对"教务工作台"的降级处理)。 */
  muted?: boolean
}

export type NavSection = {
  label?: string
  items: NavEntry[]
}
