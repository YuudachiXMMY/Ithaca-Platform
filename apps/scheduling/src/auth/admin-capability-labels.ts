// CI fix (orch-review PR#41 跟进)：这几个符号被拆出 admin-capabilities.ts 单独成文件——那个文件
// 顶部有 `import 'server-only'`(里面的函数真的要碰 DB)，而 access-capability-editor.tsx 是
// 'use client' 组件，需要在浏览器里渲染 ADMIN_CAPABILITIES/ADMIN_CAPABILITY_LABELS 这两个纯常量。
// 静态 import 不看你用到了哪个具体导出——只要整份模块进了客户端 bundle 的依赖图，`server-only`
// 这颗毒丸就会把 node_modules/postgres(进而 tls/perf_hooks 等 Node 内置模块)一起拖进浏览器包，
// `next build` 当场报 "Module not found: Can't resolve 'tls'"。镜像 src/auth/roles.ts 的做法：
// 纯标签/类型，不带 server-only，客户端组件可以安全 import。
export const ADMIN_CAPABILITIES = [
  'people',
  'courses',
  'schedule',
  'reports',
  'website',
  'exports',
] as const
export type AdminCapability = (typeof ADMIN_CAPABILITIES)[number]

export const ADMIN_CAPABILITY_LABELS: Record<
  AdminCapability,
  { title: string; description: string }
> = {
  people: { title: '人员与家庭', description: '管理学生、家长、教师与家庭关联' },
  courses: { title: '课程与班级', description: '管理课程、选课、容量与教学团队' },
  schedule: { title: '排课与审批', description: '查看排课并审批调课申请' },
  reports: { title: '进度报告', description: '查看学生学习报告与教师反馈' },
  website: { title: '官网运营', description: '管理询盘、订阅者、群发草稿与弹窗公告' },
  exports: { title: '数据下载', description: '导出 CSV 等数据文件' },
}
