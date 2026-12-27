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
 * straight to a 409 regardless of `retried`, so a visitor who just subscribed for the first time
 * could be told "you are already subscribed" and never receive the welcome mail (the `created`
 * response that would have triggered it never reached this process). `_subscribeDecision` is the
 * one place that distinguishes "really already active" (`!retried`) from "just recovered from a
 * lost response" (`retried`).
 *
 * `$lib/paraglide/messages` is mocked only so importing `./+server` does not pull in the real
 * (gitignored, build-generated) catalogue — this test never calls `_welcomeEmail`.
 */
vi.mock('$lib/paraglide/messages', () => ({}));

import { _subscribeDecision } from './+server';

describe('_subscribeDecision', () => {
	it('treats a non-retried already_active as a genuine duplicate (409)', () => {
		expect(_subscribeDecision('already_active', false)).toEqual({ kind: 'duplicate' });
	});

	it('does NOT treat a retried already_active as a duplicate — the first attempt may have succeeded', () => {
		expect(_subscribeDecision('already_active', true)).toEqual({
			kind: 'success',
			sendWelcome: false
		});
	});

	it('sends the welcome mail for a created outcome, retried or not', () => {
		expect(_subscribeDecision('created', false)).toEqual({ kind: 'success', sendWelcome: true });
		expect(_subscribeDecision('created', true)).toEqual({ kind: 'success', sendWelcome: true });
	});

	it('never sends a second welcome mail for a reactivation, retried or not', () => {
		expect(_subscribeDecision('reactivated', false)).toEqual({
			kind: 'success',
			sendWelcome: false
		});
		expect(_subscribeDecision('reactivated', true)).toEqual({
			kind: 'success',
			sendWelcome: false
		});
	});
});
