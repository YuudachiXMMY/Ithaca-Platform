import { describe, it, expect, vi, afterEach } from 'vitest'
import { scrubTokenFromRequestUrl, sentryBeforeSend } from '@/sentry-url-scrub'

// 照本仓库"未配置即惰性，而非 fail-open"的约定(SITE_INGEST_SECRET/CRON_SECRET 同理):
// SENTRY_DSN 未设时，sentry.server.config.ts / sentry.edge.config.ts 必须完全不调用
// Sentry.init。模块在 import 时就读 env 并决定要不要 init，所以每个场景都要 resetModules()
// 后重新 import，镜像 tests/push-client.test.ts 对 NEXT_PUBLIC_VAPID_PUBLIC_KEY 的做法。

const initMock = vi.fn()
vi.mock('@sentry/nextjs', () => ({ init: initMock }))

afterEach(() => {
  initMock.mockClear()
  vi.unstubAllEnvs()
})

describe('sentry.server.config — 惰性初始化', () => {
  it('SENTRY_DSN 未设置时不调用 Sentry.init', async () => {
    vi.resetModules()
    vi.stubEnv('SENTRY_DSN', '')
    await import('@/sentry.server.config')
    expect(initMock).not.toHaveBeenCalled()
  })

  it('SENTRY_DSN 设置时调用 Sentry.init 且只做错误捕获(tracesSampleRate: 0)', async () => {
    vi.resetModules()
    vi.stubEnv('SENTRY_DSN', 'https://key@o0.ingest.sentry.io/0')
    await import('@/sentry.server.config')
    expect(initMock).toHaveBeenCalledTimes(1)
    expect(initMock.mock.calls[0][0]).toMatchObject({
      dsn: 'https://key@o0.ingest.sentry.io/0',
      tracesSampleRate: 0,
    })
  })

  // v11 把 dataCollection 的默认值放宽了(httpBodies 全量收集、databaseQueryData 默认 true、
  // cookies 默认收集)——这条钉住收紧回 v10 行为的配置真的被传给了 Sentry.init，而不只是定义了
  // 却忘记接上（sentry-data-collection.ts 的注释解释了为什么这件事要紧）。
  it('SENTRY_DSN 设置时把 dataCollection 收紧回 v10 默认值', async () => {
    vi.resetModules()
    vi.stubEnv('SENTRY_DSN', 'https://key@o0.ingest.sentry.io/0')
    await import('@/sentry.server.config')
    expect(initMock.mock.calls[0][0]).toMatchObject({
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpBodies: [],
        databaseQueryData: false,
      },
    })
  })

  // dataCollection 管不到 URL 路径，见下面 sentry-url-scrub 的 describe block——这里只钉住
  // scrubber 真的被接进了 Sentry.init，不只是定义了却忘记接上。
  it('SENTRY_DSN 设置时接上 beforeSend 的 URL scrubber', async () => {
    vi.resetModules()
    vi.stubEnv('SENTRY_DSN', 'https://key@o0.ingest.sentry.io/0')
    await import('@/sentry.server.config')
    expect(initMock.mock.calls[0][0].beforeSend).toBeTypeOf('function')
  })
})

describe('sentry.edge.config — 惰性初始化', () => {
  it('SENTRY_DSN 未设置时不调用 Sentry.init', async () => {
    vi.resetModules()
    vi.stubEnv('SENTRY_DSN', '')
    await import('@/sentry.edge.config')
    expect(initMock).not.toHaveBeenCalled()
  })

  it('SENTRY_DSN 设置时调用 Sentry.init 且收紧 dataCollection', async () => {
    vi.resetModules()
    vi.stubEnv('SENTRY_DSN', 'https://key@o0.ingest.sentry.io/0')
    await import('@/sentry.edge.config')
    expect(initMock).toHaveBeenCalledTimes(1)
    expect(initMock.mock.calls[0][0]).toMatchObject({
      dsn: 'https://key@o0.ingest.sentry.io/0',
      tracesSampleRate: 0,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpBodies: [],
        databaseQueryData: false,
      },
      beforeSend: expect.any(Function),
    })
  })
})

// review-pr #56 的 Critical 发现：dataCollection 从不清洗 URL 路径本身，/s/<token>、
// /sec/<token>、/api/calendar/<token>(.../section/<token>) 这四条无鉴权公开路由把 token
// 塞进路径段，未捕获异常经 onRequestError 会把完整 URL 原样上报给 Sentry。
describe('sentry-url-scrub — 公开路由的 token 路径段', () => {
  it('清洗 /s/<token>', () => {
    expect(scrubTokenFromRequestUrl('https://dashboard.ithacateens.com/s/abc123XYZ')).toBe(
      'https://dashboard.ithacateens.com/s/[redacted]',
    )
  })

  it('清洗 /sec/<token>，且不会被 /s/ 的模式误伤(前缀不同)', () => {
    expect(scrubTokenFromRequestUrl('/sec/secretTokenHere?foo=bar')).toBe(
      '/sec/[redacted]?foo=bar',
    )
  })

  it('清洗 /api/calendar/<token>(学生 iCal feed)', () => {
    expect(scrubTokenFromRequestUrl('/api/calendar/studentTokenValue')).toBe(
      '/api/calendar/[redacted]',
    )
  })

  it('清洗 /api/calendar/section/<token>(班级 iCal feed)，保留 section/ 段', () => {
    expect(scrubTokenFromRequestUrl('/api/calendar/section/sectionTokenValue')).toBe(
      '/api/calendar/section/[redacted]',
    )
  })

  it('不触碰无关路径，例如 /dashboard/schedule', () => {
    expect(scrubTokenFromRequestUrl('/dashboard/schedule')).toBe('/dashboard/schedule')
  })

  it('sentryBeforeSend 原地改写 event.request.url 并保留事件其余字段', () => {
    const event = { request: { url: '/s/leakedToken', method: 'GET' }, level: 'error' as const }
    const result = sentryBeforeSend(event as never, {} as never)
    expect(result).toMatchObject({
      request: { url: '/s/[redacted]', method: 'GET' },
      level: 'error',
    })
  })

  it('sentryBeforeSend 在没有 request.url 时原样返回(Server Action 等无 URL 的上报路径)', () => {
    const event = { message: 'boom' }
    expect(sentryBeforeSend(event as never, {} as never)).toBe(event)
  })
})
