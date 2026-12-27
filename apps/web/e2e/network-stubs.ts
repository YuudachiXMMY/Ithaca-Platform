import type { Page } from '@playwright/test';

/**
 * Stubs `/api/popups/active` with the real "no popup configured" response.
 *
 * Needed by any spec that waits on `networkidle`: PopupBanner's fetch of this endpoint is the
 * one request on public pages whose latency depends on an upstream this suite does not control.
 * On CI `DATABASE_URL` is a deliberate placeholder (see `playwright.config.ts`), so the endpoint
 * returns a Prisma error on every page and the network never goes quiet — this was the cause of
 * two `networkidle` hangs (`smoke.spec.ts`'s font-loading tests) that shipped unnoticed until
 * CI's timeout budget caught them, and the same risk exists wherever `COURSE_SCHEDULING_API_URL`
 * happens not to be set (today's CI env for `admissions-funnel.spec.ts`'s `shot()` helper) —
 * a property of the env, not of the test, so relying on it staying unconfigured is fragile.
 *
 * An empty body is the real "no popup configured" response — also what a developer with no local
 * database sees — so stubbing it changes nothing about whatever the test is actually checking.
 */
export async function stubPopups(page: Page) {
	await page.route('**/api/popups/active', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
	);
}
