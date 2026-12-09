import { requireAuthContext } from '@/auth/context'
import { can } from '@/auth/authorize'
import { canAdminCapability } from '@/auth/admin-capability-gate'
import { listStudents } from '@/app/dashboard/students/actions'
import SectionRoster from '@/app/dashboard/courses/section-roster'
import { getSectionHeader, getSectionRoster } from '../data'

// 学生 tab: the existing SectionRoster, embedded (always-open) and SC-seeded so there's no client
// useEffect fetch. Assistant (course:read only) gets a read-only roster.
//
// orch-review PR#41 C1: org-RBAC course:['update'] alone used to decide readOnly, so an admin
// whose 'courses' admin_capability was revoked still saw a writable roster here even though
// /dashboard/courses itself was already closed to them — enrollStudent/unenrollStudent now also
// enforce the capability server-side, but the UI should reflect the same boundary instead of
// letting the click round-trip into an AuthError toast.
export default async function StudentsPanel({ sectionId }: { sectionId: string }) {
  const ctx = await requireAuthContext()
  const [{ section }, roster, allStudents, canManageRoster] = await Promise.all([
    getSectionHeader(ctx, sectionId),
    getSectionRoster(ctx, sectionId),
    listStudents(),
    canAdminCapability(ctx, 'courses'),
  ])
  const studentOptions = allStudents
    .filter((s) => s.status !== 'archived')
    .map((s) => ({ id: s.id, name: s.name }))

  return (
    <SectionRoster
      sectionId={sectionId}
      capacity={section.capacity}
      students={studentOptions}
      embedded
      readOnly={!(can(ctx.role, { course: ['update'] }) && canManageRoster)}
      initialEnrolledIds={roster.map((r) => r.id)}
    />
  )
}
