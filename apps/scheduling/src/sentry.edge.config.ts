import * as Sentry from '@sentry/nextjs'
import { env } from '@/env'

// proxy.ts 跑在 edge runtime，走这份配置而不是 sentry.server.config.ts。同样惰性:
// SENTRY_DSN 未设就不初始化。
if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    tracesSampleRate: 0,
  })
}
