import { env } from '$env/dynamic/private';

// 课程排课系统(Course-Scheduling-System)的官网数据端点客户端。
//
// 背景:询盘、订阅者、弹窗这三类数据的所有权已迁到课程排课系统 —— 那边有统一的运营控制台
// (/dashboard/site,超级管理员登录)。本站不再直接读写这些表,改为服务端调用它的 /api/site/*。
//
// 鉴权是共享密钥(X-Site-Secret),不是用户会话:调用方是本站的**服务端**,没有也不该有一个
// 能登控制台的长期用户账号。
//
// 两条失败语义,刻意不同:
//   · contact / subscribe → 调用方必须**硬失败**。悄悄丢掉一条询盘比报错糟得多。
//   · popups/active       → 调用方必须**软降级**(见 popup-cache.ts)。它在每个公开页面的
//                           热路径上,不该因为另一个服务抖动就把整站带下去。
// 所以本模块只负责"把失败如实抛出",由各调用点决定是硬失败还是软降级。

const BASE = env.COURSE_SCHEDULING_API_URL;
const SECRET = env.SITE_INGEST_SECRET;

/** 两边都配齐了才算接上。未配置时调用方会拿到 SiteApiError,而不是静默成功。 */
export const isSiteApiConfigured = Boolean(BASE && SECRET);

// 超时预算。不设的话 fetch 会一直等到对端 TCP 超时(可能数分钟),把本站的请求处理线程占住。
// 写入路径给得宽一些(它要跑一个数据库事务);弹窗读取必须短 —— 它卡住就等于首屏卡住。
const WRITE_TIMEOUT_MS = 8_000;
const READ_TIMEOUT_MS = 3_000;

export class SiteApiError extends Error {
	constructor(
		message: string,
		readonly status?: number
	) {
		super(message);
		this.name = 'SiteApiError';
	}
}

async function attempt<T>(
	path: string,
	init: { method: 'GET' | 'POST'; body?: unknown; timeoutMs: number }
): Promise<T> {
	if (!BASE || !SECRET) {
		throw new SiteApiError(
			'COURSE_SCHEDULING_API_URL / SITE_INGEST_SECRET 未配置 —— 无法读写官网运营数据'
		);
	}

	// AbortSignal.timeout 在超时时以 TimeoutError 中止 fetch,所以不需要手工 setTimeout + clear。
	let res: Response;
	try {
		res = await fetch(`${BASE.replace(/\/+$/, '')}${path}`, {
			method: init.method,
			headers: {
				'x-site-secret': SECRET,
				...(init.body === undefined ? {} : { 'content-type': 'application/json' })
			},
			body: init.body === undefined ? undefined : JSON.stringify(init.body),
			signal: AbortSignal.timeout(init.timeoutMs)
		});
	} catch (e) {
		// 网络层失败(DNS、连接拒绝、超时)。包一层统一类型,调用点就不必分辨 fetch 的各种抛法。
		throw new SiteApiError(`调用 ${path} 失败: ${e instanceof Error ? e.message : String(e)}`);
	}

	// 响应体可能不是 JSON(网关的 502 HTML 页)。解析失败不该掩盖掉真正的状态码。
	const payload = (await res.json().catch(() => null)) as {
		success?: boolean;
		data?: T;
		error?: string;
	} | null;

	if (!res.ok || !payload?.success) {
		throw new SiteApiError(payload?.error ?? `HTTP ${res.status}`, res.status);
	}
	return payload.data as T;
}

// production-audit (2026-12-17)：是否值得重试一次。网络层异常(没有 status)或下游 5xx 可能只是
// 瞬时抖动;4xx(如 subscribe 的 409 已订阅、ingest 侧的 400 校验失败)是正常的业务响应,重试
// 没有意义,原样抛出。导出成纯函数方便直接单测,不必真的发请求。
export function isRetryableSiteApiError(error: SiteApiError): boolean {
	return error.status === undefined || error.status >= 500;
}

const RETRY_DELAY_MS = 250;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// `retries` 默认 0(保持 fetchActivePopup 原有的单次请求语义——它在热路径上,失败就该立刻软
// 降级,不该为了重试把首屏卡住)。postContact / postSubscribe 传 1,减少"下游抖一下就丢单"的
// 概率,但不引入 outbox/持久化队列——这个 app 仍然无状态,持续性故障依旧硬失败。
//
// review-fix (2026-12-27)：postSubscribe 需要知道"这次调用内部重试的原因",而不只是"有没有重
// 试过"——同样是触发了重试,'network' 和 'serverError' 对应的因果不同(见 retryCauseFor)。
// call() 对 postContact / fetchActivePopup 的调用方没有这个需求(它们的返回值没有会被这种歧义
// 影响的判别式),所以把"重试原因"单独抽出一个内部函数,call() 只是丢弃它的薄包装,不改变既有
// 调用方的签名。
export type RetryCause = 'network' | 'serverError';

// 导出成纯函数,理由同 isRetryableSiteApiError——不必 mock env/fetch 就能钉住这条判别:无
// status 的失败(DNS、连接层、AbortSignal.timeout 超时)说明这次请求是否真的到达过下游都不确
// 定,所以不能排除"其实已经写入成功,只是响应在回程丢了"；有 status 的 5xx 说明下游收到了请求
// 并明确处理失败,而 postSubscribe 依赖的下游实现(recordSubscribeCore)只在"这次请求自己的插
// 入没有提交"时才会让路由层返回 5xx,所以这一类重试之后没有"自己的插入"这个混淆项。
export function retryCauseFor(error: SiteApiError): RetryCause {
	return error.status === undefined ? 'network' : 'serverError';
}

async function callWithRetryInfo<T>(
	path: string,
	init: { method: 'GET' | 'POST'; body?: unknown; timeoutMs: number; retries: number }
): Promise<{ data: T; retriedAfter: RetryCause | undefined }> {
	const maxAttempts = 1 + init.retries;
	let retriedAfter: RetryCause | undefined;
	for (let i = 1; i <= maxAttempts; i++) {
		try {
			const data = await attempt<T>(path, init);
			return { data, retriedAfter };
		} catch (e) {
			// review-fix (2026-12-27)：原先 `e as SiteApiError` 无条件断言，today 安全是因为 attempt()
			// 内每个抛出点确实都包装成了 SiteApiError，但断言本身不校验——未来 attempt() 一旦长出一个
			// 新的同步抛出点(或其依赖变了),这里会把一个非 SiteApiError 错误误判成"status === undefined
			// → 可重试",对非幂等写入(postContact/postSubscribe)多发一次副作用请求。用 instanceof 守卫,
			// 不是 SiteApiError 就原样 rethrow、立即失败,而不是静默重试。
			if (!(e instanceof SiteApiError) || i === maxAttempts || !isRetryableSiteApiError(e)) throw e;
			retriedAfter = retryCauseFor(e);
			await sleep(RETRY_DELAY_MS);
		}
	}
	// 不可达:循环要么 return,要么在最后一次尝试 throw。
	throw new SiteApiError(`调用 ${path} 失败: 重试逻辑未能返回结果`);
}

async function call<T>(
	path: string,
	init: { method: 'GET' | 'POST'; body?: unknown; timeoutMs: number; retries?: number }
): Promise<T> {
	const { data } = await callWithRetryInfo<T>(path, { ...init, retries: init.retries ?? 0 });
	return data;
}

export interface SiteContactPayload {
	name: string;
	email: string;
	phone?: string | null;
	message?: string | null;
	subscribe: boolean;
	locale?: 'en' | 'zh' | null;
	grade?: number | null;
	programs: string[];
	topic?: 'program' | 'join' | 'general' | null;
	source?: string | null;
}

/** 落库一条询盘(subscribe 为真时同事务 upsert 订阅者)。失败必须由调用方硬失败。 */
export async function postContact(payload: SiteContactPayload): Promise<void> {
	await call<unknown>('/api/site/contact', {
		method: 'POST',
		body: payload,
		timeoutMs: WRITE_TIMEOUT_MS,
		retries: 1
	});
}

/**
 * 订阅三态结果 —— 本站据此还原原有行为:
 *   created        → 发欢迎信(只有真正插入的那一方发 ⇒ 并发不会重复发)
 *   reactivated    → 不发信
 *   already_active → 通常回 409「该邮箱已订阅」—— 但见下方 `retriedAfter` 字段的例外。
 */
export type SubscribeOutcome = 'created' | 'reactivated' | 'already_active';

/**
 * review-fix (2026-12-27)：`retriedAfter` 标记这次调用内部重试的原因(`undefined` = 没有重
 * 试),理由是一个具体的竞态——`retries: 1` 本身是 production-audit (2026-12-17) 加的(见上方
 * `call()` 的注释),但当时没有区分重试原因:第一次尝试其实可能已经在排课系统那边插入成功并提
 * 交,只是响应在 8s 超时窗口内的一次断连里丢了("network" 原因,见 `retryCauseFor`)——这时
 * `callWithRetryInfo` 会把网络层异常当成"失败"自动重试一次,而第二次尝试撞见自己刚插入的那一
 * 行,拿到的 outcome 是 `already_active`。
 *
 * 如果直接把这个 `already_active` 当成"访客本来就订阅过"回 409,就是在欺骗一个刚刚成功完成首次
 * 订阅的访客——而且欢迎信也永远发不出去了(`created` 那次响应从未真正送达这里,没有任何代码路径
 * 知道该发信)。调用方(`+server.ts` 的 `_subscribeDecision`)靠 `retriedAfter` 区分"'network'
 * 重试后看到 already_active"(无法排除是自己的插入)和"没重试、或 'serverError' 重试后看到
 * already_active"(下游实现保证这两种情况下自己的插入都没有提交,确实是老订阅者)。
 */
export async function postSubscribe(payload: {
	email: string;
	name?: string | null;
}): Promise<{ outcome: SubscribeOutcome; retriedAfter: RetryCause | undefined }> {
	const { data, retriedAfter } = await callWithRetryInfo<{ outcome: SubscribeOutcome }>(
		'/api/site/subscribe',
		{ method: 'POST', body: payload, timeoutMs: WRITE_TIMEOUT_MS, retries: 1 }
	);
	return { outcome: data.outcome, retriedAfter };
}

/** 当前生效的弹窗(无则 null)。失败必须由调用方软降级 —— 见 popup-cache.ts。 */
export async function fetchActivePopup(): Promise<unknown> {
	return call<unknown>('/api/site/popups/active', {
		method: 'GET',
		timeoutMs: READ_TIMEOUT_MS
	});
}
