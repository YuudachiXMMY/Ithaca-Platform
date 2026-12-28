import { describe, it, expect } from 'vitest';
import { SiteApiError, isRetryableSiteApiError, retryCauseFor } from './site-api';

// production-audit (2026-12-17)：只测"是否该重试"这条纯判断逻辑，和 turnstile.test.ts 对
// interpretSiteverify 的取舍一致——call() 本身读 $env/dynamic/private 并发真实 fetch，要测它
// 就得同时 mock env 和网络去断言管线，而这里值得钉住的判断只有一条：什么算"瞬时故障"。

describe('isRetryableSiteApiError', () => {
	it('retries a network-level failure (no status at all)', () => {
		expect(isRetryableSiteApiError(new SiteApiError('调用失败: fetch failed'))).toBe(true);
	});

	it('retries a downstream 500', () => {
		expect(isRetryableSiteApiError(new SiteApiError('internal error', 500))).toBe(true);
	});

	it('retries a downstream 503', () => {
		expect(isRetryableSiteApiError(new SiteApiError('internal error', 503))).toBe(true);
	});

	it('does NOT retry a 400 (malformed input is not transient)', () => {
		expect(isRetryableSiteApiError(new SiteApiError('malformed JSON body', 400))).toBe(false);
	});

	it('does NOT retry a 409 (subscribe already_active is a normal outcome)', () => {
		expect(isRetryableSiteApiError(new SiteApiError('This email is already subscribed', 409))).toBe(
			false
		);
	});

	it('does NOT retry a 401 (auth misconfiguration will not fix itself)', () => {
		expect(isRetryableSiteApiError(new SiteApiError('Unauthorized', 401))).toBe(false);
	});
});

// review-fix (2026-12-27)：`retryCauseFor` 是 `callWithRetryInfo` 用来决定 `retriedAfter` 的纯判
// 断逻辑——它是本次 postSubscribe 重试竞态修复的核心,所以和 isRetryableSiteApiError 一样值得单
// 独钉住,而不必像 `call()`/`callWithRetryInfo` 本身那样需要 mock env + 真实 fetch 才能测。
describe('retryCauseFor', () => {
	it('labels a network-level failure (no status) as the ambiguous "network" cause', () => {
		expect(retryCauseFor(new SiteApiError('调用失败: fetch failed'))).toBe('network');
	});

	it('labels a downstream 5xx as "serverError" — the retried attempt\'s own write never committed', () => {
		expect(retryCauseFor(new SiteApiError('internal error', 500))).toBe('serverError');
		expect(retryCauseFor(new SiteApiError('internal error', 503))).toBe('serverError');
	});
});
