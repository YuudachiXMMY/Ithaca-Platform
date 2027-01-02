import * as Sentry from '@sentry/nextjs'
import { env } from '@/env'
import { sentryDataCollection } from '@/sentry-data-collection'
import { sentryBeforeSend } from '@/sentry-url-scrub'

// 浏览器端。Turbopack 忽略已废弃的 sentry.client.config.ts，这是现在的位置。
// NEXT_PUBLIC_SENTRY_DSN 未设就不初始化——与服务端/edge 两份配置同一惰性约定。
if (env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: env.NEXT_PUBLIC_SENTRY_DSN,
    // SENTRY_ENVIRONMENT 是服务端变量，客户端 bundle 不能读它(t3-env 会在运行时抛错)；
    // process.env.NODE_ENV 由 Next 在构建期静态替换，不是秘密，两端都能读。
    environment: process.env.NODE_ENV,
    // 只做错误捕获:不接 tracing/session replay/user feedback，范围刻意收窄。
    tracesSampleRate: 0,
    // 见 sentry-data-collection.ts：v11 默认值比 v10 宽松很多，这里收紧回去。
    dataCollection: sentryDataCollection,
    // 见 sentry-url-scrub.ts：/s/<token>、/sec/<token> 页面上的客户端异常会带上
    // window.location.href，同样需要清洗。
    beforeSend: sentryBeforeSend,
  })
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
