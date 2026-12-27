import { describe, it, expect, beforeEach } from 'vitest'
import { checkIngestRateLimit } from '@/lib/site/ingest-auth'
import { __clearAllRateLimits } from '@/lib/rate-limit'

// production-audit (2026-12-17)：/api/site/* 原先只靠共享密钥把门，没有限流。这里单测
// checkIngestRateLimit 本身（纯函数，不碰 DB），镜像 tests/rate-limit.test.ts 对底层
// consumeRateLimit 的测法。
//
// R1 review：第一版按调用方 IP 分桶，但 x-forwarded-for 是调用方可以随意携带的值，对"密钥泄露
// 后被滥用"这个恰恰要防的场景形同虚设——所以改成每条路由一个全局桶，不再按调用方区分。

beforeEach(() => {
  __clearAllRateLimits()
})

describe('checkIngestRateLimit', () => {
  it('allows attempts up to the limit, then returns 429', async () => {
    const cfg = { limit: 2, windowMs: 60_000 }
    expect(checkIngestRateLimit('contact', cfg)).toBeNull()
    expect(checkIngestRateLimit('contact', cfg)).toBeNull()
    const blocked = checkIngestRateLimit('contact', cfg)
    expect(blocked).not.toBeNull()
    expect(blocked!.status).toBe(429)
    const body = (await blocked!.json()) as { success: boolean; error: string }
    expect(body).toEqual({ success: false, error: 'Too Many Requests' })
    expect(blocked!.headers.get('retry-after')).toBeTruthy()
  })

  it('is a single global bucket per route — every caller shares the same quota', () => {
    const cfg = { limit: 1, windowMs: 60_000 }
    expect(checkIngestRateLimit('contact', cfg)).toBeNull()
    // 第二次调用——不管"调用方"是谁，都落进同一个桶，因为调用方自称的身份（如
    // x-forwarded-for）不可信。
    expect(checkIngestRateLimit('contact', cfg)).not.toBeNull()
  })

  it('buckets by route — hitting the limit on one route does not block another', () => {
    const cfg = { limit: 1, windowMs: 60_000 }
    expect(checkIngestRateLimit('contact', cfg)).toBeNull()
    expect(checkIngestRateLimit('contact', cfg)).not.toBeNull()
    expect(checkIngestRateLimit('subscribe', cfg)).toBeNull()
  })
})
