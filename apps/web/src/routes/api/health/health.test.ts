import { describe, expect, it } from 'vitest';
import { _healthStatus } from './+server';

// production-audit (2026-12-17)：这个站没有数据库，健康检查只验自己的配置、不碰下游(排课系统)
// ——和 welcome-email.test.ts 对 _welcomeEmail 的取舍一样，把判断拆成纯函数，不必 mock
// $env/dynamic/private 或发请求。

describe('_healthStatus', () => {
	it('is ok when ORIGIN is configured, regardless of the downstream site-api config', () => {
		expect(_healthStatus({ origin: true, siteApiConfigured: true })).toEqual({
			status: 'ok',
			checks: { origin: true, siteApiConfigured: true }
		});
		expect(_healthStatus({ origin: true, siteApiConfigured: false })).toEqual({
			status: 'ok',
			checks: { origin: true, siteApiConfigured: false }
		});
	});

	it('is misconfigured when ORIGIN is missing — the condition csrf.ts currently only surfaces on the first public POST', () => {
		expect(_healthStatus({ origin: false, siteApiConfigured: true })).toEqual({
			status: 'misconfigured',
			checks: { origin: false, siteApiConfigured: true }
		});
	});
});
