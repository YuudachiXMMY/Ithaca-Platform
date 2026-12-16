import {
  Bell,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  FileText,
  Globe,
  GraduationCap,
  UserCircle,
  Users,
} from 'lucide-react'
import type { NavEntry, NavSection } from '@/components/shell/nav-types'

export function buildDashboardNav({
  canManageUsers,
  canManageSite,
  unreadCount,
}: {
  canManageUsers: boolean
  canManageSite: boolean
  unreadCount: number
}): NavSection[] {
  const primary: NavEntry[] = [{ href: '/dashboard/schedule', label: '排课', icon: CalendarRange }]

  if (canManageUsers) {
    primary.push({
      href: '/dashboard/users',
      label: '用户管理',
      icon: Users,
      activeMatch: 'prefix',
    })
  }

  // 教务工作台/课程/报告:原 nav-links.tsx 里视觉分组的一簇(课程/报告是教务工作台下的次要入口),
  // 这里保留为三条独立的真实 <a href>,靠 muted 弱化视觉层级而不是收进二级菜单——
  // 收进默认收起的二级菜单会破坏 dashboard/smoke.spec.ts 对这两个链接的直接断言。
  primary.push(
    { href: '/dashboard/teach', label: '教务工作台', icon: GraduationCap, activeMatch: 'prefix' },
    { href: '/dashboard/courses', label: '课程&班级管理', icon: BookOpen, muted: true },
    { href: '/dashboard/reports', label: '报告', icon: FileText, muted: true },
    {
      href: '/dashboard/reschedule',
      label: '改期申请',
      icon: CalendarClock,
      activeMatch: 'prefix',
    },
    {
      href: '/dashboard/notifications',
      label: '通知',
      icon: Bell,
      activeMatch: 'prefix',
      count: unreadCount,
    },
    { href: '/dashboard/calendar', label: '日历订阅', icon: CalendarDays },
  )

  const sections: NavSection[] = [{ items: primary }]

  // 官网运营(询盘/订阅者/邮件群发/弹窗)管的是 ithacateens.com 的数据而非本机构教务,
  // 单独分组且仅平台超管可见。
  if (canManageSite) {
    sections.push({
      label: '平台运营',
      items: [{ href: '/dashboard/site', label: '官网运营', icon: Globe, activeMatch: 'prefix' }],
    })
  }

  sections.push({
    items: [{ href: '/dashboard/account', label: '账户', icon: UserCircle, activeMatch: 'prefix' }],
  })

  return sections
}
