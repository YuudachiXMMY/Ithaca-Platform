import { describe, it, expect, vi, afterEach } from 'vitest'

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
})

describe('sentry.edge.config — 惰性初始化', () => {
  it('SENTRY_DSN 未设置时不调用 Sentry.init', async () => {
    vi.resetModules()
    vi.stubEnv('SENTRY_DSN', '')
    await import('@/sentry.edge.config')
    expect(initMock).not.toHaveBeenCalled()
  })
})
