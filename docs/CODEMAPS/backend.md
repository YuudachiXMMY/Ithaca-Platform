<!-- Generated: 2026-12-16 | Files scanned: 677 (codegraph index) | Token estimate: ~750 -->

# Backend — Routes & Server Logic

## apps/web (SvelteKit) — thin, stateless

No DB. Every API route either proxies to scheduling or generates static output.

```
POST /api/contact          → validate+turnstile+rate-limit → site-api.ts → scheduling POST /api/site/contact
POST /api/subscribe        → validate+rate-limit           → site-api.ts → scheduling POST /api/site/subscribe
GET  /api/popups/active    → popup-cache.ts (soft cache)   → site-api.ts → scheduling GET /api/site/popups/active
GET  /og/[...slug]         → +server.ts, prerendered share-card PNG
GET  /robots.txt           → +server.ts
GET  /sitemap.xml          → +server.ts
```

Key files: `src/lib/server/{site-api,popup-cache,guard,validation,turnstile,rate-limit,mail,csrf}.ts`

## apps/scheduling (Next.js App Router)

### Auth & MCP transport
```
ALL  /api/auth/[...all]        → better-auth handler (src/auth/auth.ts)
ALL  /api/[transport]          → MCP server entry (src/mcp/register-tools.ts) — exposes schedule/reschedule
                                   etc. as MCP tools; same core fns as dashboard Server Actions
```

### Cross-app ingest (called by web, see `[[architecture]]`)
```
POST /api/site/contact
POST /api/site/subscribe
GET  /api/site/popups/active
```
Auth: `src/lib/site/ingest-auth.ts`. Core CRUD: `src/lib/site/admin-core.ts` (contacts/subscribers/popups/campaigns).

### Exports, feeds, cron
```
GET  /api/calendar/[token]                    → ICS feed, student share link
GET  /api/calendar/section/[token]            → ICS feed, section share link
GET  /api/export/section/[sectionId]          → teacher export
GET  /api/export/student/[studentId]/ics      → parent ICS download
GET  /api/export/student/[studentId]/png      → schedule-card PNG (schedule-card-render.tsx)
GET  /api/portal/export/ics                   → portal "this week" ICS
GET  /api/reports/[reportId]/pdf              → progress report PDF (report-pdf.tsx, @react-pdf/renderer)
GET  /api/reports/section/[sectionId]
GET  /api/cron/reminders                      → scheduled reminder dispatch (reminder-core.ts)
GET  /api/health
```

### Server Actions (not routes — called directly from Server Components)
Pattern: `page.tsx` → `requireAuthContext()` + `requirePermission/requireAdminCapability` → `actions.ts` (thin, request-coupled) → `*-core.ts` (shared, pure-ish business logic, also used by MCP tools) → `forTenant(ctx)` → drizzle.

Core logic files (`src/lib/`): `schedule-core.ts` (create/reschedule + conflict check), `conflict.ts`, `add-sessions.ts`, `reminder-core.ts`, `notification-core.ts`, `report-core.ts`/`report-draft.ts`/`report-prompt.ts` (LLM-assisted progress reports, uses `@anthropic-ai/sdk`/`openai`), `lesson-note-core.ts`, `push-core.ts`, `share.ts` (tokenized share links), `ical-feed.ts`.

Auth/authorization layer (`src/auth/`): `context.ts` (AuthContext incl. `tenantId`), `authorize.ts`/`scope.ts` (permission + ownership checks, e.g. `actorOwnsSection`), `admin-capability-gate.ts`, `roles.ts`, `permissions.ts`.

### Dashboard vs Portal
- `/dashboard/*` — staff (admin/teacher/assistant) surfaces: schedule, courses, students, users, site console (`dashboard/site/*` = former web admin), reports, teach (teacher-scoped, ownership-gated).
- `/portal/*` — parent/student-facing: home, account, notes, notifications, reports, reschedule requests.
- `/s/[token]`, `/sec/[token]` — public, unauthenticated token-gated share pages (student/section schedule card).

See also: `[[architecture]]`, `[[frontend]]`, `[[data]]`
