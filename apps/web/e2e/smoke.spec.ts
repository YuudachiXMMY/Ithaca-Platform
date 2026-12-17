import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HeaderHarness } from './pages/header.page';

// Route coverage is DERIVED from /sitemap.xml rather than hardcoded. The sitemap endpoint
// already enumerates routes with `import.meta.glob('/src/routes/**/+page.svelte')`, so a new
// page (e.g. /admissions, /results) joins this suite the moment it exists — no list to forget
// to update. It also means a route accidentally dropped from the sitemap fails here loudly.
async function sitemapPaths(request: APIRequestContext): Promise<string[]> {
	const res = await request.get('/sitemap.xml');
	expect(res.status(), '/sitemap.xml must be served').toBe(200);
	const xml = await res.text();

	const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
	expect(locs.length, 'sitemap must not be empty').toBeGreaterThan(0);

	// <loc> carries the canonical absolute origin (PUBLIC_SITE_URL); we test localhost.
	return [...new Set(locs.map((href) => new URL(href).pathname))].sort();
}

test.describe('public routes', () => {
	test('every sitemap route responds 200 in both locales', async ({ request }) => {
		const paths = await sitemapPaths(request);

		// 20 public pages x {en, zh} — the original 12, plus the eight the Academics / Student
		// Life / About groups added. Guards against the sitemap silently collapsing to a handful
		// of entries, which would make the per-path loop vacuously pass.
		expect(paths.length).toBeGreaterThanOrEqual(40);
		expect(paths.filter((p) => p.startsWith('/zh')).length).toBeGreaterThanOrEqual(20);

		const failures: string[] = [];
		for (const path of paths) {
			const res = await request.get(path);
			if (res.status() !== 200) failures.push(`${path} -> ${res.status()}`);
		}
		expect(failures, 'routes that did not return 200').toEqual([]);
	});

	test('no public route is excluded from indexing, and admin leaves this origin', async ({
		request
	}) => {
		const home = await (await request.get('/')).text();
		expect(home).not.toContain('name="robots" content="noindex"');

		// There is no admin surface here any more: /admin/* 302s to the scheduling app's console
		// (hooks.server.ts), so there is no local HTML left to mark noindex. maxRedirects:0 keeps
		// this assertion off the network — the default would chase the redirect to the real host.
		const admin = await request.get('/admin/login', { maxRedirects: 0 });
		expect(admin.status()).toBe(302);
		expect(admin.headers()['location']).toContain('/dashboard/site');
	});

	// A map rather than a list because the legacy slugs do not share one destination: the two
	// interview paths were folded into Ithaca Dialogues, while `ai-entrepreneurship-camp` is the
	// SAME programme under its new name and must land on its own page. Asserting a single shared
	// destination would have let the camp→bootcamp stub point anywhere and still pass.
	//
	// EVERY `+page.ts`-only redirect stub in `src/routes` belongs here, and the completeness test
	// below enforces that mechanically. It is enforced rather than asked for because this map held
	// three of ten entries until 2026-11-11: the revamp added five stubs
	// (`/academics/stem`, `/programs/engineering-projects`, `/programs/summer-winter-camps`,
	// `/programs/ithaca-night`, `/student-life`) and removed their old coverage from
	// `a11y.spec.ts` — correctly, since they render no content — without adding any here. Two more
	// (`/programs/ev-challenge`, `/results`) had never been covered at all.
	//
	// Nothing else reaches them: each stub sets `prerender = false` and is deliberately excluded
	// from `/sitemap.xml`, so the sitemap-derived sweep at the top of this file never visits one.
	// That matters because the flag is load-bearing — prerendering a redirect emits a 200
	// meta-refresh page instead of a real 308, which is invisible to a human clicking through.
	const LEGACY_SLUGS: Record<string, string> = {
		// Pre-2026-11.
		'/programs/elite-interview': '/programs/ithaca-dialogues',
		'/programs/ai-pioneers-interview': '/programs/ithaca-dialogues',
		'/programs/ai-entrepreneurship-camp': '/programs/ai-entrepreneurship-bootcamp',
		'/programs/ev-challenge': '/programs/ev-team',
		'/results': '/success-stories',
		// Retired by the 2026-11 revamp.
		'/academics/stem': '/academics',
		'/programs/engineering-projects': '/programs/engineering-foundations',
		'/programs/summer-winter-camps': '/programs/ai-investment-lab',
		'/programs/ithaca-night': '/news',
		'/student-life': '/news'
	};

	test('the legacy program slugs still redirect to the canonical route', async ({ request }) => {
		for (const [legacy, canonical] of Object.entries(LEGACY_SLUGS)) {
			const res = await request.get(legacy, { maxRedirects: 0 });
			expect(res.status(), `${legacy} should 308`).toBe(308);
			expect(res.headers()['location'], `${legacy} should point at ${canonical}`).toContain(
				canonical
			);
		}
	});

	/**
	 * The map above is only a gate if it is complete, and "someone remembers to add a line" is
	 * what already failed. So the stub set is read off the route tree instead: every `+page.ts`
	 * that issues a 308 must appear in `LEGACY_SLUGS`, with the destination the source actually
	 * names.
	 *
	 * Reading `src/routes` from an e2e spec is deliberate and is the same instinct as deriving the
	 * route sweep from `/sitemap.xml` — coverage that is derived cannot drift from the thing it
	 * covers. The assertions above still carry the INTENT (that `ev-challenge` lands on EV Team
	 * and not merely on something); this one carries the COVERAGE.
	 */
	test('every redirect stub in the route tree is covered by the map above', async () => {
		const routes = fileURLToPath(new URL('../src/routes', import.meta.url));
		const stubs: Record<string, string> = {};
		const walk = (dir: string, urlPath: string) => {
			for (const entry of readdirSync(dir, { withFileTypes: true })) {
				if (entry.isDirectory()) {
					// Skip SvelteKit groups `(…)` and params `[…]`: neither is a fixed URL to request.
					if (/^[([]/.test(entry.name)) continue;
					walk(`${dir}/${entry.name}`, `${urlPath}/${entry.name}`);
				} else if (entry.name === '+page.ts') {
					const source = readFileSync(`${dir}/${entry.name}`, 'utf8');
					const target = /redirect\(308,\s*localizeHref\('([^']+)'/.exec(source);
					if (target) stubs[urlPath] = target[1];
				}
			}
		};
		walk(routes, '');

		// Guards the guard: a walk that finds nothing must fail, not pass vacuously.
		expect(Object.keys(stubs).length).toBeGreaterThanOrEqual(10);
		expect(Object.keys(stubs).sort()).toEqual(Object.keys(LEGACY_SLUGS).sort());
		for (const [path, target] of Object.entries(stubs)) {
			expect(LEGACY_SLUGS[path], `${path} redirects to ${target} in source`).toBe(target);
		}
	});

	// The renamed programme's stub is the one that can break silently: a 308 whose target is itself
	// (or whose target 308s back) is an infinite loop a browser reports as ERR_TOO_MANY_REDIRECTS,
	// and the assertion above — which only reads the Location header — would still pass.
	test('the renamed bootcamp route is a real page, not another redirect', async ({ request }) => {
		const res = await request.get('/programs/ai-entrepreneurship-bootcamp');
		expect(res.status()).toBe(200);
	});
});

test.describe('locale switch', () => {
	// The switcher renders in exactly two places, and NOT both at every viewport: the mobile drawer
	// (`Header.svelte`, inside `{#if mobileOpen}` — on desktop it is not in the DOM at all) and the
	// first footer column (`Footer.svelte`; it moved down out of the header bar when the bar grew to
	// seven items, see the comment there). There is no desktop-bar copy. Hence `:visible` plus
	// `.first()` rather than a header-scoped locator: on desktop the hamburger is `lg:hidden`, so
	// nothing is clicked open and the link we hit is the footer's.
	async function switchLocaleTo(page: import('@playwright/test').Page, href: string) {
		const hamburger = page.locator('header button[aria-expanded]').first();
		if (await hamburger.isVisible()) await hamburger.click();
		await page.locator(`a[href="${href}"]:visible`).first().click();
	}

	// R-I18N-3: the switch must preserve the current path, not dump the visitor on the homepage in
	// the other language. These two cases are the PATH; the query and the hash are the two after
	// them, which this comment used to claim in a parenthesis and nothing asserted.
	test('preserves the current path when going en -> zh', async ({ page }) => {
		await page.goto('/programs/ev-team');
		await switchLocaleTo(page, '/zh/programs/ev-team');
		await expect(page).toHaveURL(/\/zh\/programs\/ev-team$/);
		await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
	});

	test('preserves the current path when going zh -> en', async ({ page }) => {
		await page.goto('/zh/programs/ev-team');
		await switchLocaleTo(page, '/programs/ev-team');
		await expect(page).toHaveURL(/\/programs\/ev-team$/);
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	});

	/**
	 * The query and the hash. Until now this was a parenthesis in the comment above and nothing
	 * else — neither case asserted it, and the switcher was broken in exactly that gap: both
	 * `LanguageSwitcher.svelte` and `LocaleSuggestion.svelte` derived their target from
	 * `deLocalizeUrl(page.url).pathname`, which drops the search AND the hash.
	 *
	 * `/admissions?program=ev-team#book` is the URL a programme page's "Register" CTA produces
	 * (`$lib/program-cta`), so it is what a visitor who switches language mid-funnel is actually on.
	 * `?program=` is read on the client by `resolveProgramParam`, which ticks the programme's
	 * checkbox, opens the qualification disclosure and posts the slug to `/api/contact`; `#book`
	 * is what puts the form — the LAST of six sections — on screen. Losing them is a blank form at
	 * the top of the page, not an untidy URL. The two path-only cases above pass either way.
	 *
	 * `switchLocaleTo` locates by full href, so the expected string IS most of the assertion: the
	 * link has to be rendered with the query and the hash before it can be clicked. (Which also
	 * means these two cases need hydration — the prerendered HTML carries the query-free href,
	 * because prerendering has no query to see. The locator retries until it does.)
	 */
	test('preserves the query and the hash when going en -> zh', async ({ page }) => {
		await page.goto('/admissions?program=ev-team#book');
		await switchLocaleTo(page, '/zh/admissions?program=ev-team#book');
		await expect(page).toHaveURL(/\/zh\/admissions\?program=ev-team#book$/);
		await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
	});

	test('preserves the query and the hash when going zh -> en', async ({ page }) => {
		await page.goto('/zh/admissions?program=ev-team#book');
		await switchLocaleTo(page, '/admissions?program=ev-team#book');
		await expect(page).toHaveURL(/\/admissions\?program=ev-team#book$/);
		// The URL pattern above also matches the /zh one it started on, so this is what proves the
		// switch happened rather than silently doing nothing — same pairing as the cases above.
		await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	});

	test('only the zh document loads the CJK font stylesheet', async ({ page }) => {
		// The whole point of the per-locale gate in +layout.svelte: an English visitor must
		// not pay for the Noto Sans SC @font-face declarations, nor for the faces themselves.
		await page.goto('/');
		await expect(page.locator('link[href="/fonts/noto-sans-sc.css"]')).toHaveCount(0);

		await page.goto('/zh');
		await expect(page.locator('link[href="/fonts/noto-sans-sc.css"]')).toHaveCount(1);
	});

	// The assertion above is a proxy — it checks that the <link> is absent, not that no bytes
	// were fetched, and a proxy is exactly what let the opposite defect run in production for
	// months: the stylesheet WAS linked on /zh and the browser still downloaded zero of the 505
	// subsets, because `--font-stack-body` carried a generic family in front of 'Noto Sans SC'
	// and CSS font matching stops at a generic. Nothing in the suite noticed, because nothing
	// looked at the network. These two tests look at the network.
	/**
	 * `networkidle` is the right wait for these two — they are about what the network did, so they
	 * have to wait for it to stop — but it cannot arrive while something on the page is still
	 * failing. On CI `DATABASE_URL` is a deliberate placeholder (see `playwright.config.ts`), so
	 * `/api/popups/active` returns a Prisma error on every page and the network never goes quiet:
	 * these were the only two tests in this file using `networkidle` and the only two that hung,
	 * at any budget.
	 *
	 * Stubbing it keeps the wait honest rather than trading it for a weaker one. An empty body is
	 * the real "no popup configured" response, which is also what a developer with no local
	 * database sees, so this changes nothing about font loading — the thing actually under test.
	 */
	async function stubPopups(page: Page) {
		await page.route('**/api/popups/active', (route) =>
			route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
		);
	}

	test('English pages fetch zero CJK font bytes', async ({ page }) => {
		await stubPopups(page);
		const cjk: string[] = [];
		page.on('request', (r) => {
			if (r.url().includes('noto-sans-sc')) cjk.push(new URL(r.url()).pathname);
		});
		await page.goto('/', { waitUntil: 'networkidle' });
		expect(cjk, 'an English page requested a CJK font resource').toEqual([]);
	});

	test('Chinese pages actually fetch the Noto Sans SC faces, one per weight', async ({ page }) => {
		await stubPopups(page);
		const faces = new Set<string>();
		page.on('response', (r) => {
			const p = new URL(r.url()).pathname;
			if (p.startsWith('/fonts/noto-sans-sc/') && p.endsWith('.woff2')) faces.add(p);
		});
		await page.goto('/zh', { waitUntil: 'networkidle' });

		// scripts/build-cjk-subset.ts emits one file per weight, site-wide. Two weights: 400 for
		// body copy and 700 for headings and buttons. Light was dropped because all weights are
		// fetched (there is no unicode-range to skip any) and 373 KB was competing with the LCP
		// element. A count of 0 means the font stack regressed to a generic family again — the
		// defect that ran in production for months; a count above 2 means either the stock
		// Fontsource partitioning came back or a weight was added without re-measuring.
		expect([...faces].sort(), 'CJK faces fetched on /zh').toEqual([
			'/fonts/noto-sans-sc/noto-sans-sc-subset-400.woff2',
			'/fonts/noto-sans-sc/noto-sans-sc-subset-700.woff2'
		]);
	});
});

// Scoped by href, not `.first()`. There are now THREE dropdown triggers in the bar (About,
// Academics, Programs) and About is the first of them, so `.first()` quietly stopped testing
// the menu this block is named after — while still passing, because About also opens and also
// has menuitems. A selector for "a dropdown" is not a selector for "this dropdown". Moved onto
// HeaderHarness alongside the drawer helper below, so any future suite needing the Programs
// trigger does not have to re-derive this scoping.
test.describe('programs dropdown', () => {
	/**
	 * Every group that HAS children renders a trigger that offers them.
	 *
	 * This is a DOM assertion on purpose. `nav.test.ts` proves the data — that About, Academics and
	 * Student Life each carry `children` — and the data was correct while Student Life rendered as a
	 * plain link with no menu at all, because the header had two separate loops and only the
	 * left-hand one had an `{#if item.children}` branch. Nothing failed: the bar looked right, the
	 * mobile drawer rendered the submenu fine, and every existing test passed. Asserting the
	 * rendered triggers is the only level at which that is visible.
	 */
	test('every dropdown group in the bar actually opens one', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name === 'mobile-chrome', 'desktop nav is hidden on mobile');

		await page.goto('/');
		// The three boards plus About. Student Life left the bar in the 2026-11 revamp and Research
		// joined it; `/admissions` is in the bar too but as a CTA button with no menu, so it is
		// correctly absent here.
		const GROUPS = ['/academics', '/programs', '/research', '/about-us'];

		// The count matters as much as the members: it is what fails if a fifth group is added to
		// NAV_ITEMS and only the data side is updated.
		await expect(page.locator('header a[aria-haspopup="true"]')).toHaveCount(GROUPS.length);
		for (const href of GROUPS) {
			await expect(
				page.locator(`header a[aria-haspopup="true"][href="${href}"]`),
				`${href} should be a dropdown trigger`
			).toHaveCount(1);
		}
	});

	// WCAG 2.1.1. The trigger advertises aria-haspopup="true" + aria-expanded, so a
	// keyboard user is told a menu exists; it must actually be openable without a mouse.
	test('opens from the keyboard and exposes every program', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name === 'mobile-chrome', 'desktop nav is hidden on mobile');

		await page.goto('/');
		const trigger = new HeaderHarness(page).programsTrigger();
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');

		await trigger.focus();
		await expect(trigger).toBeFocused();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true');

		const menu = page.locator('header [role="menu"]');
		await expect(menu).toBeVisible();
		// R-GLB-1 is "every programme", so the count IS the requirement. `not.toHaveCount(0)`
		// passed for the three-plus-catch-all shape that requirement was written to replace.
		//
		// FIVE since the 2026-11 revamp, not six, and the drop is not a regression: this menu now
		// lists the PROJECTS board, and Ithaca Dialogue moved to the Research group (it is filed on
		// the research board). Six programmes still exist and all six are still reachable from the
		// bar — `src/lib/data/nav.test.ts` derives that from `Program.board` rather than trusting a
		// number here.
		await expect(menu.locator('[role="menuitem"]')).toHaveCount(5);
	});

	/**
	 * The behaviour `role="menu"` promises. Until 2026-11-11 the handler answered every ArrowDown
	 * with `querySelector('[role="menuitem"]')` — the FIRST item — so the menu could be entered and
	 * never walked: a keyboard or screen-reader user was told "menu" and then pinned to entry one.
	 *
	 * axe cannot see this (it checks the roles are well-formed, not that the behaviour exists) and
	 * the test above only asserted the panel opens, so nothing in the suite noticed. Pressing twice
	 * is the whole point — one press passed before the fix too.
	 */
	test('arrow keys walk the menu rather than re-entering it', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name === 'mobile-chrome', 'desktop nav is hidden on mobile');

		await page.goto('/');
		await new HeaderHarness(page).programsTrigger().focus();
		const items = page.locator('header [role="menu"] [role="menuitem"]');
		await expect(items).toHaveCount(5);

		await page.keyboard.press('ArrowDown');
		await expect(items.nth(0)).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(
			items.nth(1),
			'a second ArrowDown must advance, not re-focus item one'
		).toBeFocused();

		await page.keyboard.press('ArrowUp');
		await expect(items.nth(0)).toBeFocused();
		// Wrapping, per the APG menu pattern.
		await page.keyboard.press('ArrowUp');
		await expect(items.nth(4), 'ArrowUp from the first item wraps to the last').toBeFocused();

		await page.keyboard.press('Home');
		await expect(items.nth(0)).toBeFocused();
		await page.keyboard.press('End');
		await expect(items.nth(4)).toBeFocused();
	});

	test('closes on Escape and returns focus to the trigger', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name === 'mobile-chrome', 'desktop nav is hidden on mobile');

		await page.goto('/');
		const trigger = new HeaderHarness(page).programsTrigger();
		await trigger.focus();
		await expect(page.locator('header [role="menu"]')).toBeVisible();

		await page.keyboard.press('Escape');
		await expect(page.locator('header [role="menu"]')).toHaveCount(0);
		await expect(trigger).toBeFocused();
	});
});

/**
 * The mobile drawer's accordion.
 *
 * The drawer used to render each group as a full-width LINK with a 36px chevron button beside it:
 * the row said "About" and went to /about-us, and the submenu was reachable only by hitting the
 * arrow. On a phone that is the wrong default — the four groups are containers, and the thing a
 * thumb lands on is the label. So the row is now a button that expands, and the group's own page
 * moved INSIDE the submenu as its last entry (`drawerChildren`).
 *
 * Playwright's `click()` is the only level this is visible at: `nav.test.ts` proves the submenu
 * DATA reaches every index page, and that data was equally correct while the row still navigated.
 */
test.describe('mobile nav drawer', () => {
	test('a group row expands its submenu instead of navigating', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'mobile-chrome', 'the drawer only exists below lg');

		await page.goto('/');
		const drawer = await new HeaderHarness(page).openDrawer();

		const academics = drawer.locator('button[aria-controls="drawer-submenu-/academics"]');
		await expect(academics).toHaveAttribute('aria-expanded', 'false');
		// Nothing at the top level of the drawer links to /academics any more — if a link survives
		// there, the row is still navigable and this change did not land.
		await expect(drawer.locator('a[href="/academics"]')).toHaveCount(0);

		await academics.click();

		await expect(academics).toHaveAttribute('aria-expanded', 'true');
		// The assertion the whole change is about: still on the homepage, submenu now open.
		await expect(page).toHaveURL(/\/$/);

		const submenu = drawer.locator('ul[id="drawer-submenu-/academics"]');
		await expect(submenu).toBeVisible();
		await expect(submenu.locator('a[href="/academics/ap"]')).toBeVisible();
		// Last, not first — the tracks are what the visitor opened the group to see.
		await expect(submenu.locator('a').last()).toHaveAttribute('href', '/academics');

		// And it is a real toggle, not a one-way open.
		await academics.click();
		await expect(academics).toHaveAttribute('aria-expanded', 'false');
		await expect(drawer.locator('ul[id="drawer-submenu-/academics"]')).toHaveCount(0);
	});

	test('one group at a time — opening the next collapses the last', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'mobile-chrome', 'the drawer only exists below lg');

		await page.goto('/');
		const drawer = await new HeaderHarness(page).openDrawer();

		const about = drawer.locator('button[aria-controls="drawer-submenu-/about-us"]');
		const programs = drawer.locator('button[aria-controls="drawer-submenu-/programs"]');

		await about.click();
		await expect(about).toHaveAttribute('aria-expanded', 'true');

		await programs.click();
		await expect(programs).toHaveAttribute('aria-expanded', 'true');
		await expect(about).toHaveAttribute('aria-expanded', 'false');
	});

	test('a childless row is still a link and still navigates', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'mobile-chrome', 'the drawer only exists below lg');

		await page.goto('/');
		const drawer = await new HeaderHarness(page).openDrawer();

		// Home / Admissions / Contact Us have no children, so nothing about them changed.
		await expect(drawer.locator('button[aria-expanded]')).toHaveCount(4);
		await drawer.locator('a[href="/admissions"]').click();
		await expect(page).toHaveURL(/\/admissions$/);
	});

	test('a submenu link navigates and closes the drawer', async ({ page }, testInfo) => {
		test.skip(testInfo.project.name !== 'mobile-chrome', 'the drawer only exists below lg');

		await page.goto('/');
		const drawer = await new HeaderHarness(page).openDrawer();

		await drawer.locator('button[aria-controls="drawer-submenu-/programs"]').click();
		await drawer.locator('ul[id="drawer-submenu-/programs"] a[href="/programs"]').click();

		await expect(page).toHaveURL(/\/programs$/);
		// Navigating closes the drawer (the $effect on `path` in Header), so the hamburger reports
		// collapsed again. Asserted via the toggle rather than the panel's aria-label, which is
		// localized.
		await expect(page.locator('header button[aria-expanded]').first()).toHaveAttribute(
			'aria-expanded',
			'false'
		);
	});
});

test.describe('contact form', () => {
	// The page carries two role="alert" live regions: the contact form's and the newsletter
	// form's. The latter is intentionally always present but empty (correct aria-live
	// practice), so match only the region that actually has content.
	const liveError = (page: import('@playwright/test').Page) =>
		page.getByRole('alert').filter({ hasText: /\S/ });

	test('rejects an empty submission client-side without a network call', async ({ page }) => {
		let posted = false;
		await page.route('**/api/contact', (route) => {
			posted = true;
			return route.abort();
		});

		await page.goto('/contact-us');
		await page.getByRole('button', { name: /send|submit|提交|发送/i }).click();

		await expect(liveError(page)).toBeVisible();
		expect(posted, 'an empty form must not reach the server').toBe(false);
	});

	test('surfaces the error in the active locale', async ({ page }) => {
		await page.goto('/zh/contact-us');
		await page.getByRole('button', { name: /提交|发送|send|submit/i }).click();

		// A Chinese visitor must not be shown an English validation message.
		await expect(liveError(page)).toHaveText(/[一-鿿]/);
	});
});

test.describe('header scroll state', () => {
	/**
	 * The bar is transparent over a dark hero and animates to a light, opaque bar past 20px.
	 *
	 * `header-contrast.spec.ts` asserts the colours are legible in each state, but it would pass
	 * even if the transition never fired: band-* over a dark hero and ink over a light page both
	 * clear 4.5:1, so "the header never changed" and "the header changed correctly" are the same
	 * green. Nothing pinned the transition itself.
	 *
	 * It is also, incidentally, the only check in the suite that the header HYDRATES. `scrolled` is
	 * client state; if the JS fails to load the header freezes in its server-rendered form, looks
	 * plausible, and every other assertion in the suite still passes. That exact failure is easy to
	 * produce by accident — a stale asset manifest will do it.
	 */
	test('a dark-hero route flips to the light bar on scroll, and back', async ({ page }) => {
		const header = new HeaderHarness(page);
		await page.goto('/programs/ev-team');
		// NOT a candidate for expect.poll: confirmed by reproduction (3 isolated reruns, 2 failures)
		// that scrolling before this wait races the header's own hydration, not just its 500ms CSS
		// transition. The scroll listener is attached post-hydration; scrollTo() before that fires a
		// 'scroll' event nobody is listening for yet, and nothing afterwards re-fires it — so a poll
		// that scrolls as soon as the (trivially-true) pre-scroll state resolves can scroll too early
		// and then wait out its own timeout on a state that will never arrive. Every read below waits
		// out hydration-or-transition, whichever is slower, rather than racing either.
		await page.waitForTimeout(700);

		expect(await header.state(), 'at the top of a dark hero').toEqual({
			painted: false,
			blurred: false,
			scrim: 1,
			inkLogo: false
		});

		await page.evaluate(() => window.scrollTo(0, 500));
		await page.waitForTimeout(700);
		expect(await header.state(), 'scrolled past the hero').toEqual({
			painted: true,
			blurred: true,
			scrim: 0,
			inkLogo: true
		});

		// Reversible. A one-way flip would look fine in every screenshot taken going down the page.
		await page.evaluate(() => window.scrollTo(0, 0));
		await page.waitForTimeout(700);
		expect(await header.state(), 'back at the top').toEqual({
			painted: false,
			blurred: false,
			scrim: 1,
			inkLogo: false
		});
	});

	// `/programs`, not `/contact-us` and not `/admissions`. Both of those now open on a full-bleed
	// photo hero (`shared/PageHero.svelte`) and belong to the dark case above; `/contact-us` was the
	// last top-level page still opening on centred text over a bare background, and it stopped being
	// one with the admissions/contact redesign.
	//
	// The `/programs` INDEX is the remaining content page that genuinely opens on white — the
	// programme DETAIL pages under it are dark, which is exactly the distinction the trailing slash
	// in `headerOnDark`'s `startsWith('/programs/')` draws and `nav.test.ts` pins.
	test('a light route is already ink, and only gains the bar', async ({ page }) => {
		const header = new HeaderHarness(page);
		await page.goto('/programs');
		await page.waitForTimeout(700);

		// No scrim and no white wordmark on a page that opens on white, scrolled or not.
		expect(await header.state()).toEqual({
			painted: false,
			blurred: false,
			scrim: 0,
			inkLogo: true
		});

		await page.evaluate(() => window.scrollTo(0, 500));
		await page.waitForTimeout(700);
		expect(await header.state()).toEqual({
			painted: true,
			blurred: true,
			scrim: 0,
			inkLogo: true
		});
	});
});

test.describe('global chrome', () => {
	test('the skip link is the first focusable element and targets main', async ({ page }) => {
		await page.goto('/');
		await page.keyboard.press('Tab');

		const skip = page.locator(':focus');
		await expect(skip).toHaveAttribute('href', /#/);
		const href = await skip.getAttribute('href');
		await expect(page.locator(href!)).toHaveCount(1);
	});

	test('every page has exactly one h1', async ({ request }) => {
		const paths = await sitemapPaths(request);
		const offenders: string[] = [];

		for (const path of paths) {
			const html = await (await request.get(path)).text();
			const count = (html.match(/<h1[\s>]/g) ?? []).length;
			if (count !== 1) offenders.push(`${path} has ${count} <h1>`);
		}
		expect(offenders).toEqual([]);
	});
});
