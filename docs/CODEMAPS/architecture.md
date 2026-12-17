<!-- Generated: 2026-12-16 | Files scanned: 677 (codegraph index) | Token estimate: ~550 -->

# Architecture — ithaca-platform

Two independent apps, one git repo. No root `package.json`/lockfile (deliberate — see root `README.md`). Always `cd apps/<app>` before any npm command.

```
apps/
  web/          ithacateens.com            SvelteKit 2 · stateless (no DB) · branch: prod
  scheduling/   dashboard.ithacateens.com  Next.js 16 · PostgreSQL 17 + RLS · branch: prod-scheduling
```

## Service boundaries

- **web**: public marketing site. No database, no Better Auth, no Prisma (removed 2026-10-10, commit `552a31c`). `/admin/*` 302-redirects to scheduling's `/dashboard/site`.
- **scheduling**: everything stateful — tenant data, auth (Better Auth), portal, dashboard, MCP server, PDF/ICS/PNG export, cron reminders.

## Cross-app contract (web → scheduling)

Shared secret header `X-Site-Secret` (env `SITE_INGEST_SECRET`, must match both sides).

| web endpoint | calls scheduling | failure semantics |
|---|---|---|
| `POST /api/contact` | `POST /api/site/contact` | hard fail → 500 |
| `POST /api/subscribe` | `POST /api/site/subscribe` | hard fail → 500 |
| `GET /api/popups/active` | `GET /api/site/popups/active` | soft-degrade → "no popup" (hot path on every public page; cached in `apps/web/src/lib/server/popup-cache.ts`) |

- web client: `apps/web/src/lib/server/site-api.ts` (8s write / 3s read timeout budget)
- scheduling endpoints: `apps/scheduling/src/app/api/site/*`, auth in `apps/scheduling/src/lib/site/ingest-auth.ts`
- scheduling tables: `apps/scheduling/src/db/schema/site.ts` — platform-global, **no `tenant_id`** (allowlisted exception to tenant model)

Asymmetry is intentional: silently dropping an inquiry is worse than a 500; popup read is on the hot path and shouldn't take the whole site down on a scheduling blip.

## Tenant isolation (scheduling only)

Two layers — see `[[data]]` for schema detail:
1. App layer: `forTenant(ctx)` (`src/db/tenant.ts`) — scopes every query to `ctx.tenantId`.
2. DB layer: Postgres RLS (migration `drizzle/0026_tenant_rls.sql`), runtime connects as role `app_rt` (restricted). ADR: `docs/adr/0003-tenant-isolation-rls-enabled.md` (supersedes and invalidates `0001` — don't follow `0001`).

`forTenant(ctx)` is still the only legal app-code path; RLS is defense-in-depth, not a substitute. `scripts/` and `tests/` use `@/db/admin` (BYPASSRLS) — real cross-tenant access there, failures are silent (empty rows, no error). CI enforces this via `apps/scheduling/scripts/check-tenant-db-access.ts`.

## Deploy

| app | branch | mechanism |
|---|---|---|
| web | `prod` | push → GHCR image build → `ssh iweb ops deploy` |
| scheduling | `prod-scheduling` | push → server clones branch, builds **on the server** → `ssh icourse ops deploy` |

Orchestration lives in a separate repo, `IthacaServer`.

See also: `[[backend]]`, `[[frontend]]`, `[[data]]`, `[[dependencies]]`
