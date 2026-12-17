<!-- Generated: 2026-12-16 | Files scanned: 677 (codegraph index) | Token estimate: ~600 -->

# Data — PostgreSQL 17 (apps/scheduling only)

apps/web has **no database** (removed 2026-10-10, commit `552a31c`). Any doc/comment referencing a web `DATABASE_URL` or `prisma/schema.prisma` is stale.

## ORM & access pattern

Drizzle ORM. Schema files: `apps/scheduling/src/db/schema/*.ts`. Shared column helpers in `_helpers.ts`: `primaryId()` (nanoid text PK), `tenantId()` (bare `text('tenant_id')`, = Better Auth `organizationId`), `createdAt()`/`updatedAt()`.

Two access paths:
- `@/db` + `forTenant(ctx)` (`src/db/tenant.ts`) — **the only legal path from app code**. Sets a Postgres GUC per-transaction and relies on RLS; chainable/awaitable wrapper preserves row types.
- `@/db/admin` — superuser, BYPASSRLS. Only `scripts/` and `tests/` may import it; app code importing it is a CI failure (`scripts/check-tenant-db-access.ts`).

## Tables (`src/db/schema/`)

| File | Tenant-scoped? | Notes |
|---|---|---|
| `student.ts` | yes | |
| `course.ts` | yes | |
| `section-teacher.ts` | yes | teacher ↔ class-section join |
| `enrollment.ts` | yes | student ↔ section join |
| `lesson.ts` | yes | individual scheduled occurrences; conflict checks scope to this |
| `attendance.ts` | yes | |
| `note.ts` | yes | teacher notes on students |
| `progress-report.ts` | yes | LLM-assisted report drafts (see `report-core.ts`) |
| `notification.ts` | yes | |
| `push-subscription.ts` | yes | web-push endpoints |
| `calendar-feed.ts` | yes | ICS feed tokens |
| `share-link.ts` / `section-share-link.ts` | yes | tokenized public share pages (`/s/[token]`, `/sec/[token]`) |
| `portal-link.ts` | yes | parent↔student portal linking |
| `admin-capability.ts` | yes | per-tenant feature/capability flags |
| `access-audit-log.ts` | yes | staff access audit trail |
| `grade.ts`, `reserved.ts`, `enums.ts` | — | lookups / shared enums |
| `relations.ts` | — | drizzle relations graph, not a table |
| **`site.ts`** | **no** | **allowlisted exception** — platform-global web-site tables (contact messages, subscribers, popups, email campaigns); no `tenant_id` by design, `forTenant` doesn't type-check against it |

Better Auth owns its own tables (`organization`, `user`, `session`, etc.) via `@better-auth/drizzle-adapter` — not listed above, see `src/auth/auth.ts`.

## Row Level Security

Migration `drizzle/0026_tenant_rls.sql` enables RLS on the 20 tenant-scoped tables above. Runtime connects as restricted role `app_rt` (`RLS_ROLE_OPTIONS` connection option — any `postgres(...)` in `src/` must pass this, enforced by the same CI script). ADR `docs/adr/0003-tenant-isolation-rls-enabled.md` is current; `docs/adr/0001-*` is superseded/wrong, do not follow it.

## Migrations

33 migrations in `apps/scheduling/drizzle/*.sql` as of this scan (latest: `0032_admin_capability_access_audit_enums.sql`). Run via scheduling's own migration tooling — see `apps/scheduling/CLAUDE.md`.

See also: `[[architecture]]`, `[[backend]]`
