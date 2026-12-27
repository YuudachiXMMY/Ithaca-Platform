import { json, type RequestHandler } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { isSiteApiConfigured } from '$lib/server/site-api';

export const prerender = false;

// production-audit (2026-12-17)：这个站没有数据库，所以健康检查不是"数据库连得上吗"，而是
// "这个进程自己的配置对不对"——而且刻意**不**调用下游(排课系统)。理由和 popup-cache.ts 的软
// 降级同一条:健康检查要是依赖下游可达性，下游一抖就会把这个服务也标成不健康，等于把弹窗热
// 路径那种"不该互相拖累"的设计，在运维层面又破坏一遍。
//
// ORIGIN 缺失是目前唯一真正会让站"全站表单打不开"却没有任何启动期报错的配置——csrf.ts 的
// validateOrigin 在它缺失时对每个公开 POST 返回 403，但只有第一个真实请求打进来才会暴露。这里
// 把它提前到健康检查里。isSiteApiConfigured 只作为参考信息:它缺失时 contact/subscribe 硬失败、
// 弹窗软降级——都已经是可见/可预期的行为，不构成"这个服务本身不健康"。
export function _healthStatus(checks: { origin: boolean; siteApiConfigured: boolean }): {
	status: 'ok' | 'misconfigured';
	checks: { origin: boolean; siteApiConfigured: boolean };
} {
	return { status: checks.origin ? 'ok' : 'misconfigured', checks };
}

export const GET: RequestHandler = ({ setHeaders }) => {
	setHeaders({ 'cache-control': 'no-store' });
	const health = _healthStatus({
		origin: Boolean(env.ORIGIN),
		siteApiConfigured: isSiteApiConfigured
	});
	return json(health, { status: health.status === 'ok' ? 200 : 503 });
};
