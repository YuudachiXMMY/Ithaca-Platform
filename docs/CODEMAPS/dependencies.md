<!-- Generated: 2026-12-16 | Files scanned: 677 (codegraph index) | Token estimate: ~550 -->

# Dependencies — External Services & Integrations

No root-level dependency manager — each app has its own `package.json`/lockfile/`node_modules`. Never run npm at the repo root (see `AGENTS.md`). Note: `apps/*/node_modules` are currently symlinks left over from the repo merge — `npm ci` inside the app before trusting them.

## apps/web (SvelteKit)

| Service/lib | Purpose |
|---|---|
| Upstash Redis + `@upstash/ratelimit` | rate-limiting `/api/contact`, `/api/subscribe` |
| Turnstile (Cloudflare) | bot-check on public forms (`src/lib/server/turnstile.ts`) |
| nodemailer | transactional mail from the contact/subscribe flow |
| Fontsource (`@fontsource-variable/inter`, `/manrope`) | self-hosted variable fonts |
| GSAP | scroll/entry motion (`Reveal`) |
| Threlte / three.js | any 3D visuals |
| Paraglide | i18n (en/zh), compiled at build via `npm run check` |
| **scheduling (cross-app)** | contact/subscribe/popups — see `[[architecture]]` |

No database, no auth provider of its own.

## apps/scheduling (Next.js)

| Service/lib | Purpose |
|---|---|
| PostgreSQL 17 + Drizzle ORM | primary store, RLS-enforced — see `[[data]]` |
| Better Auth + `@better-auth/drizzle-adapter` | auth, sessions, organizations (= tenants) |
| `@modelcontextprotocol/server` + `mcp-handler` | exposes scheduling actions (create/reschedule lesson, etc.) as MCP tools at `/api/[transport]`, same core logic as dashboard Server Actions (`src/mcp/register-tools.ts`) |
| `@anthropic-ai/sdk`, `openai` | LLM-assisted progress-report drafting (`src/lib/report-prompt.ts`, `report-draft.ts`) |
| FullCalendar (`@fullcalendar/*`) | dashboard schedule calendar UI |
| `rrule` + `src/lib/rrule-build.ts` | recurrence rule generation for repeating lessons |
| `ical-generator`, `@touch4it/ical-timezones` | ICS feed/export generation |
| `@react-pdf/renderer` | progress-report PDF export |
| `playwright` | server-side PNG rendering of schedule cards (`schedule-card-render.tsx`), not used for the app's own e2e tests (those live under `tests/e2e/`) |
| `qrcode` | QR codes on schedule-card PNG/share pages |
| web-push | push notifications (`push-core.ts`, `push-endpoint.ts`) |
| `archiver` | zipped export bundles |
| nodemailer | reminder/notification email |
| `luxon` | all date/timezone math (`APP_TIME_ZONE`, America/Toronto) — do not use native `Date` math for business logic |
| `katex` / `rehype-katex` / `remark-math` | math rendering in markdown notes/reports |

## Cross-service / platform

- GHCR — web's release image registry.
- `IthacaServer` (separate repo) — deploy orchestration for both apps' prod branches; `ssh iweb`/`ssh icourse ops deploy`.
- Shared secret `SITE_INGEST_SECRET` — the only coupling between the two apps at runtime, see `[[architecture]]`.

See also: `[[architecture]]`, `[[backend]]`, `[[data]]`
