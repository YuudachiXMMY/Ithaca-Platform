<!-- Generated: 2026-12-16 | Files scanned: 677 (codegraph index) | Token estimate: ~700 -->

# Frontend — Page Trees & Components

## apps/web (SvelteKit 2, Svelte 5 runes)

```
src/routes/
  +layout.svelte          Header/Footer/PopupBanner/LocaleSuggestion shell; skipped when isAdmin
  +page.svelte            home
  about-us/(+page, our-team/+page)
  academics/(+page, ap, ossd, sat-act, tutoring, university-support)
  admissions/+page
  contact-us/+page
  news/+page
  programs/(+page, ai-entrepreneurship-bootcamp, ai-investment-lab,
            engineering-foundations, ev-team, ithaca-dialogues, project-studio)
  research/+page
  success-stories/+page
  privacy/+page · terms/+page
```

Every page composes a `<Seo>` component (title/description/canonical/hreflang/OG) — see `apps/web/src/lib/components/Seo.svelte`. i18n via Paraglide (`src/lib/paraglide/messages`, `m.*()` calls), locale = en/zh.

Components (`src/lib/components/`): `about/`, `academics/`, `admissions/`, `contact/`, `home/`, `media/`, `programs/` (shared `ProgramPage.svelte` template), `results/`, `shared/` (`PlaceholderPage.svelte` for unwritten content, see `docs/CONTENT-GAPS.md`), `layout/`, plus standalone `JsonLd`, `LanguageSwitcher`, `LocaleSuggestion`, `NewsletterForm`, `PopupBanner`.

State/motion: Svelte 5 runes (`$state`, `$derived`), GSAP-based `Reveal` motion wrapper, Threlte (`@threlte/core`/`extras`, three.js) for any 3D elements.

## apps/scheduling (Next.js 16, React 19, App Router)

```
src/app/
  (auth)/(login, signup)/page.tsx
  page.tsx                                root — redirects by role
  dashboard/                               staff surface, layout.tsx = AppShell(Sidebar+Topbar+MobileNav)
    page.tsx · account · calendar · courses · notifications · reports
    reschedule · schedule (+ calendar.tsx, FullCalendar) · students
    site/(page, contacts, emails, popups, subscribers)   ← former web /admin
    teach/(page, [sectionId]/page — ownership-gated via requireOwnedSection)
    users/(page, access)
  portal/                                  parent/student surface, layout.tsx = AppShell
    page.tsx (_home/schedule-panel.tsx) · account · notes · notifications
    reports · reschedule
  s/[token]/page.tsx                       public share: student schedule card
  sec/[token]/page.tsx                     public share: section schedule card
  privacy/page.tsx
```

Shared chrome: `src/components/shell/` (`AppShell` → `Sidebar`/`Topbar`/`MobileNav`), `src/components/ui/` (design-system primitives: `button`, `field`, `panel`, `heading`, `pagination-nav`, …).

Per-section private dirs (`_components`, `_home`, `_nav` inside `dashboard/` and `portal/`) hold route-local, non-routable helpers (Next.js underscore-prefix convention).

Data flow: Server Component (`page.tsx`) calls a `data.ts`/`*-core.ts` function with `AuthContext`, which calls `forTenant(ctx)` — never raw `db`. Mutations go through `actions.ts` (Server Actions) calling the same `*-core.ts` the MCP tools use (see `[[backend]]`).

See also: `[[architecture]]`, `[[backend]]`
