import 'server-only'
import { and, eq, inArray } from 'drizzle-orm'
import { forTenant } from '@/db/tenant'
import { adminCapability } from '@/db/schema'
import type { AuthContext } from '@/auth/context'

// M3: 管理员细颗粒权限 —— 只对持有 admin 角色、但不是超管(ctx.isPlatformAdmin)的账号生效。
// owner 与超管永远全通过，不查这张表(调用方在 requirePagePermission/requirePermission 旁边
// 另加一层 hasAdminCapability 检查之前，先判 isSuperAdmin 短路)。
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

// Figma 原型的默认值 —— 新管理员默认拿到"人员/排课/报告"，官网运营与数据下载需要超管显式授予。
// 只在"新建管理员"和"提升为管理员"两个入口落地(src/auth/staff.ts 的 createStaffUserCore /
// setStaffRoleCore)；日后调整权限走 Access 页的显式勾选，不会再触发默认值。
export const DEFAULT_ADMIN_CAPABILITIES: AdminCapability[] = ['people', 'schedule', 'reports']

export async function listAdminCapabilities(
  ctx: AuthContext,
  userId: string,
): Promise<AdminCapability[]> {
  const rows = await forTenant(ctx).select(adminCapability, eq(adminCapability.userId, userId))
  return rows.map((r) => r.capability as AdminCapability)
}

// 一次性把某管理员的权限集合替换成 next(不是增量授予/撤销)——跟 Access 页"勾选后一次性保存"
// 的交互对称，调用方不需要自己做 diff。
export async function setAdminCapabilities(
  ctx: AuthContext,
  userId: string,
  next: AdminCapability[],
): Promise<void> {
  const current = await listAdminCapabilities(ctx, userId)
  const nextSet = new Set(next)
  const currentSet = new Set(current)
  const toAdd = next.filter((c) => !currentSet.has(c))
  const toRemove = current.filter((c) => !nextSet.has(c))
  if (toRemove.length > 0) {
    await forTenant(ctx).deleteWhere(
      adminCapability,
      and(eq(adminCapability.userId, userId), inArray(adminCapability.capability, toRemove))!,
    )
  }
  for (const capability of toAdd) {
    await forTenant(ctx).insert(adminCapability, { userId, capability })
  }
}

export async function seedDefaultAdminCapabilities(
  ctx: AuthContext,
  userId: string,
): Promise<void> {
  await setAdminCapabilities(ctx, userId, DEFAULT_ADMIN_CAPABILITIES)
}

export async function clearAdminCapabilities(ctx: AuthContext, userId: string): Promise<void> {
  await forTenant(ctx).deleteWhere(adminCapability, eq(adminCapability.userId, userId))
}

export async function hasAdminCapability(
  ctx: AuthContext,
  userId: string,
  capability: AdminCapability,
): Promise<boolean> {
  const rows = await forTenant(ctx).select(
    adminCapability,
    and(eq(adminCapability.userId, userId), eq(adminCapability.capability, capability))!,
  )
  return rows.length > 0
}
