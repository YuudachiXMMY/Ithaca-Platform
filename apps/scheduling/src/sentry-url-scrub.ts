import * as Sentry from '@sentry/nextjs'

// review-pr #56 的 Critical 发现:dataCollection(sentry-data-collection.ts)的去敏只覆盖
// query string / header / cookie / body，从不清洗 URL **路径**本身——Sentry 官方文档原话
// ("Request URL" 一节):"a secret in a path segment, such as /reset/<token>, is sent unless
// you add a custom URL scrubber"。本项目恰好有 4 条无鉴权公开路由把 token 塞进路径段
// (token 本身就是凭据，见 AGENTS.md「入口」表)：/s/<token>、/sec/<token>、
// /api/calendar/<token>、/api/calendar/section/<token>。这些路由自己没有 try/catch，任何
// 未捕获异常都会经 onRequestError → Sentry.captureRequestError 把完整 URL(含 token)原样
// 上报给第三方。这里就是官方文档说的那个"custom URL scrubber"，接在各 Sentry.init 的
// beforeSend 里生效。
const TOKEN_PATH_PATTERNS = [
  /(\/s\/)[^/?#]+/,
  /(\/sec\/)[^/?#]+/,
  // 顺序不重要：可选的 "section/" 分组各自独立匹配，不会互相吞掉。
  /(\/api\/calendar\/(?:section\/)?)[^/?#]+/,
]

export function scrubTokenFromRequestUrl(url: string): string {
  let scrubbed = url
  for (const pattern of TOKEN_PATH_PATTERNS) {
    scrubbed = scrubbed.replace(pattern, '$1[redacted]')
  }
  return scrubbed
}

type SentryInitOptions = NonNullable<Parameters<typeof Sentry.init>[0]>
type BeforeSend = NonNullable<SentryInitOptions['beforeSend']>

export const sentryBeforeSend: BeforeSend = (event) => {
  if (event.request?.url) {
    event.request.url = scrubTokenFromRequestUrl(event.request.url)
  }
  return event
}
