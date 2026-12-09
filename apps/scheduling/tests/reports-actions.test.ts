import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '@/db/admin'
import { adminCapability } from '@/db/schema'
import type { AuthContext } from '@/auth/context'

// reports/actions.ts (createReportDraft/updateReportNarrative/approveReport) wires the M3
// 'reports' admin_capability checkpoint. requireAdminCapability sits OUTSIDE each function's try
// block here (same placement as the requirePermission check right above it), so a denial REJECTS
// the promise rather than resolving {ok:false}. Each denial case is paired with a grant case for
// the SAME function — a copy-pasted checkpoint with the wrong capability string would still pass
// the denial test, so only the matching grant test can catch it.

const { requireAuthContext } = vi.hoisted(() => ({ requireAuthContext: vi.fn() }))
vi.mock('@/auth/context', async (importActual) => ({
  ...(await importActual<typeof import('@/auth/context')>()),
  requireAuthContext,
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const core = vi.hoisted(() => ({
  createReportDraftCore: vi.fn(),
  updateReportNarrativeCore: vi.fn(),
  approveReportCore: vi.fn(),
}))
vi.mock('@/lib/report-core', () => core)

import {
  createReportDraft,
  updateReportNarrative,
  approveReport,
} from '@/app/dashboard/reports/actions'

const org = 'org_report_act'
const adminId = 'u_report_act_admin'
const ownerId = 'u_report_act_owner'
const adminCtx: AuthContext = {
  tenantId: org,
  userId: adminId,
  role: 'admin',
  isPlatformAdmin: false,
}
const ownerCtx: AuthContext = {
  tenantId: org,
  userId: ownerId,
  role: 'owner',
  isPlatformAdmin: false,
}

const grantCapability = () =>
  db
    .insert(adminCapability)
    .values({
      id: `cap_ra_${adminId}_reports`,
      tenantId: org,
      userId: adminId,
      capability: 'reports',
    })

const cleanup = () => db.delete(adminCapability).where(eq(adminCapability.tenantId, org))

beforeEach(async () => {
  vi.clearAllMocks()
  await cleanup()
  requireAuthContext.mockResolvedValue(adminCtx)
  core.createReportDraftCore.mockResolvedValue({ id: 'r1' })
  core.updateReportNarrativeCore.mockResolvedValue({ id: 'r1' })
  core.approveReportCore.mockResolvedValue({ id: 'r1' })
})
afterAll(cleanup)

describe('reports/actions — M3 reports capability gate', () => {
  it('createReportDraft：缺 reports 能力的 admin 被拒绝（throws），Core 从不被调用', async () => {
    await expect(
      createReportDraft({
        studentId: 's1',
        periodStart: new Date().toISOString(),
        periodEnd: new Date().toISOString(),
      }),
    ).rejects.toThrow('FORBIDDEN')
    expect(core.createReportDraftCore).not.toHaveBeenCalled()
  })

  it('createReportDraft：授予 reports 能力后放行', async () => {
    await grantCapability()
    const res = await createReportDraft({
      studentId: 's1',
      periodStart: new Date().toISOString(),
      periodEnd: new Date().toISOString(),
    })
    expect(res).toEqual({ ok: true, report: { id: 'r1' } })
  })

  it('updateReportNarrative：缺 reports 能力的 admin 被拒绝（throws）', async () => {
    await expect(updateReportNarrative({ id: 'r1', narrative: '文本' })).rejects.toThrow(
      'FORBIDDEN',
    )
    expect(core.updateReportNarrativeCore).not.toHaveBeenCalled()
  })

  it('updateReportNarrative：授予 reports 能力后放行', async () => {
    await grantCapability()
    const res = await updateReportNarrative({ id: 'r1', narrative: '文本' })
    expect(res).toEqual({ ok: true, report: { id: 'r1' } })
    expect(core.updateReportNarrativeCore).toHaveBeenCalledTimes(1)
  })

  it('approveReport：缺 reports 能力的 admin 被拒绝（throws）', async () => {
    await expect(approveReport('r1')).rejects.toThrow('FORBIDDEN')
    expect(core.approveReportCore).not.toHaveBeenCalled()
  })

  it('approveReport：授予 reports 能力后放行', async () => {
    await grantCapability()
    const res = await approveReport('r1')
    expect(res).toEqual({ ok: true, report: { id: 'r1' } })
    expect(core.approveReportCore).toHaveBeenCalledTimes(1)
  })

  it('owner 不受 M3 能力体系约束', async () => {
    requireAuthContext.mockResolvedValue(ownerCtx)
    const res = await approveReport('r1')
    expect(res).toEqual({ ok: true, report: { id: 'r1' } })
  })

  it('owner 不受 M3 能力体系约束 —— updateReportNarrative 同样不受影响', async () => {
    requireAuthContext.mockResolvedValue(ownerCtx)
    const res = await updateReportNarrative({ id: 'r1', narrative: '文本' })
    expect(res).toEqual({ ok: true, report: { id: 'r1' } })
  })
})
