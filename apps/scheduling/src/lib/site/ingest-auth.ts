import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { env } from '@/env'
import { consumeRateLimit } from '@/lib/rate-limit'

// /api/site/* 的主体验证:官网(ithacateens.com)服务端携带共享密钥调用本项目。
// 做法照 /api/cron/reminders 的既有约定 —— 恒定时间比对，未配置即 401 惰性，绝不 fail-open。
//
// 为什么是共享密钥而不是 Better Auth:调用方是一个**服务**，没有也不该有用户会话。
// 给它造一个长期有效的用户账号反而扩大了攻击面(那个账号能登控制台)。

/**
 * 校验请求头里的密钥。
 *
 * 返回 null 表示通过;否则返回要直接回给调用方的 401 响应。
 *
 * fail closed 的三种情况都返回 401:
 *   · 服务器未配置 SITE_INGEST_SECRET → 端点保持惰性(官网还没接上时不该意外放行);
 *   · 请求没带密钥;
 *   · 密钥不匹配(含长度不同 —— timingSafeEqual 在长度不等时会抛，必须先挡)。
 *
 * 响应体刻意不区分这三者:对探测者来说"为什么被拒"本身就是情报。
 */
export function checkIngestSecret(req: Request): Response | null {
  const provided = req.headers.get('x-site-secret') ?? undefined
  const expected = env.SITE_INGEST_SECRET
  if (!expected || !provided) return unauthorized()
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  // 长度守卫:timingSafeEqual 在长度不等时抛异常，所以不能省。长度本身会泄漏(这是
  // timingSafeEqual 的固有限制)，但密钥是 48 字节随机值，长度不构成可利用的情报。
  if (a.length !== b.length || !timingSafeEqual(a, b)) return unauthorized()
  return null
}

function unauthorized(): Response {
  return Response.json({ success: false, error: 'Unauthorized' }, { status: 401 })
}

// production-audit (2026-12-17)：三个 /api/site/* 端点原先只靠共享密钥把门，没有限流 —— 密钥一旦
// 泄露或本项目这边误触发重试风暴，没有第二道防线。
//
// R1 review：第一版按 x-forwarded-for 分桶，但 `COURSE_SCHEDULING_API_URL` 允许配成内网地址
// （apps/web 的 .env.example），这条调用链不保证经过任何会清洗/改写该头的反代——它本来就是
// 客户端可以在请求里随意携带的值。对着"密钥泄露"这个恰恰要防的场景：拿到密钥的调用方只要在每次
// 请求换一个伪造的 x-forwarded-for，就能让每次请求落进一个全新的桶，限流形同虚设。所以改成
// **每条路由一个全局桶**，不按调用方分——仍然能挡住两个真实场景（密钥泄露后的批量滥用、本项目
// 自己的重试风暴），且不依赖一个这里验证不了的信任假设。代价是"正常流量也共用同一个桶"，但调用方
// 本来就只有官网一个服务端，这正是它的预期用法。
//
// 复用 src/lib/rate-limit.ts 的进程内滑动窗口——和该文件文档的限制一致：单实例部署下有效，不
// 跨实例/不过重启，命中真实威胁模型（见该文件顶部注释），不需要再引入 Redis。
/**
 * 限流检查。返回 null 表示通过；否则返回要直接回给调用方的 429 响应。
 * 必须在 checkIngestSecret 通过之后调用——未鉴权的请求不应该消耗限流配额。
 */
export function checkIngestRateLimit(
  routeKey: string,
  config: { limit: number; windowMs: number },
): Response | null {
  const key = `site:${routeKey}`
  const result = consumeRateLimit(key, config)
  if (result.allowed) return null
  return Response.json(
    { success: false, error: 'Too Many Requests' },
    { status: 429, headers: { 'retry-after': Math.ceil(result.retryAfterMs / 1000).toString() } },
  )
}
