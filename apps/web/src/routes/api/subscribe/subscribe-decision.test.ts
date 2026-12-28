import { describe, expect, it, vi } from 'vitest';

/**
 * `_subscribeDecision` — whether a retried call to postSubscribe should still surface the
 * `already_active` outcome as a 409 "already subscribed" to the visitor.
 *
 * review-fix (2026-12-27): the bug this guards against. `site-api.ts`'s `call()` retries once on
 * a retryable failure (no status, or a downstream 5xx). If the FIRST attempt actually committed
 * the insert and only its response was lost on the wire, the retry's own attempt collides with
 * that row and comes back `already_active` — even though, from the visitor's point of view, this
 * is their first ever successful subscribe. Before this fix, that `already_active` was mapped
 * straight to a 409 regardless of whether the call retried, so a visitor who just subscribed for
 * the first time could be told "you are already subscribed" and never receive the welcome mail
 * (the `created` response that would have triggered it never reached this process).
 *
 * `retriedAfter` narrows this further than a plain boolean would: a retry triggered by a
 * downstream 5xx (`'serverError'`) is unambiguous — the scheduling app's `recordSubscribeCore`
 * only returns 5xx when THIS attempt's own write never committed, so `already_active` after that
 * kind of retry is still a genuine duplicate and must stay a 409. Only a retry triggered by a
 * network-layer failure (`'network'`, no HTTP status — the request's fate is unknown) creates the
 * ambiguity `_subscribeDecision` accepts as success.
 *
 * `$lib/paraglide/messages` is mocked only so importing `./+server` does not pull in the real
 * (gitignored, build-generated) catalogue — this test never calls `_welcomeEmail`.
 */
vi.mock('$lib/paraglide/messages', () => ({}));

import { _subscribeDecision } from './+server';

describe('_subscribeDecision', () => {
	it('treats a non-retried already_active as a genuine duplicate (409)', () => {
		expect(_subscribeDecision('already_active', undefined)).toEqual({ kind: 'duplicate' });
	});

	it('still treats a serverError-retried already_active as a genuine duplicate — the retried attempt never committed its own write', () => {
		expect(_subscribeDecision('already_active', 'serverError')).toEqual({ kind: 'duplicate' });
	});

	it('does NOT treat a network-retried already_active as a duplicate — the first attempt may have succeeded', () => {
		expect(_subscribeDecision('already_active', 'network')).toEqual({
			kind: 'success',
			sendWelcome: false
		});
	});

	it('sends the welcome mail for a created outcome, regardless of retry cause', () => {
		expect(_subscribeDecision('created', undefined)).toEqual({
			kind: 'success',
			sendWelcome: true
		});
		expect(_subscribeDecision('created', 'serverError')).toEqual({
			kind: 'success',
			sendWelcome: true
		});
		expect(_subscribeDecision('created', 'network')).toEqual({
			kind: 'success',
			sendWelcome: true
		});
	});

	it('never sends a second welcome mail for a reactivation, regardless of retry cause', () => {
		expect(_subscribeDecision('reactivated', undefined)).toEqual({
			kind: 'success',
			sendWelcome: false
		});
		expect(_subscribeDecision('reactivated', 'serverError')).toEqual({
			kind: 'success',
			sendWelcome: false
		});
		expect(_subscribeDecision('reactivated', 'network')).toEqual({
			kind: 'success',
			sendWelcome: false
		});
	});
});
