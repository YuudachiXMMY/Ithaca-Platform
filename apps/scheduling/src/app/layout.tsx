import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { IBM_Plex_Mono, Inter, Manrope } from 'next/font/google'
import './globals.css'
import { ServiceWorkerRegister } from './sw-register'

// 自托管(构建期打包,不产生运行期对外请求)。中文字符始终走 globals.css 里的 CJK 回退链,
// 这三个字体只接管 Latin 字形。
const manrope = Manrope({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-manrope',
  display: 'swap',
})
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})
const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-plex-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: '课程排课系统',
  description: '独立教师的学生、课程与排课管理系统',
  manifest: '/manifest.webmanifest', // explicit is fine; Next also auto-injects the link
  appleWebApp: { capable: true, statusBarStyle: 'default', title: '排课' },
  icons: { apple: '/apple-touch-icon.png' },
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="zh-Hans"
      suppressHydrationWarning
      className={`${manrope.variable} ${inter.variable} ${ibmPlexMono.variable}`}
    >
      <body className="min-h-dvh antialiased">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  )
}
