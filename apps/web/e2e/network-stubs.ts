import type { Page } from '@playwright/test';

/**
 * Stubs `/api/popups/active` with the real "no popup configured" response.
 *
 * Needed by any spec that waits on `networkidle`: PopupBanner's fetch of this endpoint is the
 * one request on public pages whose latency depends on an upstream this suite does not control.
 * If `COURSE_SCHEDULING_API_URL` is configured but points at an unreachable host, popup-cache.ts
 * retries against it on every cache miss and each attempt eats up to `READ_TIMEOUT_MS` (3s, see
 * site-api.ts) before falling back — enough, across several page loads, to blow past a test's
 * `networkidle` wait. That was the cause of two `networkidle` hangs (`smoke.spec.ts`'s
 * font-loading tests) that shipped unnoticed until CI's timeout budget caught them, and the same
 * risk exists wherever `COURSE_SCHEDULING_API_URL` happens to be set to something unreachable.
 * Today's CI env leaves it fully unset instead, which makes popup-cache.ts short-circuit before
 * ever calling fetch — a property of the env, not of the test, so relying on it staying
 * unconfigured is fragile.
 *
 * An empty body is the real "no popup configured" response — also what a developer with no
 * scheduling backend configured sees — so stubbing it changes nothing about whatever the test is
 * actually checking.
 */
export async function stubPopups(page: Page) {
	await page.route('**/api/popups/active', (route) =>
		route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
	);
}
