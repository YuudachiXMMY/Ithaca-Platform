import * as Sentry from '@sentry/nextjs'
import { env } from '@/env'
import { sentryDataCollection } from '@/sentry-data-collection'
import { sentryBeforeSend } from '@/sentry-url-scrub'

// 照本项目"未配置即惰性，而非 fail-open"的约定(SITE_INGEST_SECRET/CRON_SECRET 等同理):
// SENTRY_DSN 没设就完全不初始化，Sentry.captureException 在未初始化时是安全的空操作。
if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    // 只做错误捕获，不做性能追踪/采样——范围刻意收窄，APM 是另一个决定。
    tracesSampleRate: 0,
    // 见 sentry-data-collection.ts：v11 默认值比 v10 宽松很多，这里收紧回去。
    dataCollection: sentryDataCollection,
    // 见 sentry-url-scrub.ts：dataCollection 不清洗 URL 路径，/s/<token> 等公开路由的 token
    // 会原样上报，这里补上官方文档点名要求的自定义 scrubber。
    beforeSend: sentryBeforeSend,
  })
}
