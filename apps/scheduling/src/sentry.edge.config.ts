import * as Sentry from '@sentry/nextjs'
import { env } from '@/env'
import { sentryDataCollection } from '@/sentry-data-collection'
import { sentryBeforeSend } from '@/sentry-url-scrub'

// proxy.ts 跑在 edge runtime，走这份配置而不是 sentry.server.config.ts。同样惰性:
// SENTRY_DSN 未设就不初始化。
if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    tracesSampleRate: 0,
    // 见 sentry-data-collection.ts：v11 默认值比 v10 宽松很多，这里收紧回去。
    dataCollection: sentryDataCollection,
    // 见 sentry-url-scrub.ts：proxy.ts 跑在这个 runtime，同样需要清洗 /s/<token> 等路径。
    beforeSend: sentryBeforeSend,
  })
}
