import {
  Bell,
  CalendarClock,
  CalendarRange,
  NotebookPen,
  TrendingUp,
  UserCircle,
} from 'lucide-react'
import type { NavSection } from '@/components/shell/nav-types'

export function buildPortalNav(unreadCount: number): NavSection[] {
  return [
    {
      items: [
        { href: '/portal', label: '课表', icon: CalendarRange },
        {
          href: '/portal/reschedule',
          label: '改期申请',
          icon: CalendarClock,
          activeMatch: 'prefix',
        },
        { href: '/portal/notes', label: '课节笔记', icon: NotebookPen, activeMatch: 'prefix' },
        { href: '/portal/reports', label: '进度报告', icon: TrendingUp, activeMatch: 'prefix' },
        {
          href: '/portal/notifications',
          label: '通知',
          icon: Bell,
          activeMatch: 'prefix',
          count: unreadCount,
        },
        { href: '/portal/account', label: '账户', icon: UserCircle, activeMatch: 'prefix' },
      ],
    },
  ]
}
