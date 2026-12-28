import * as Sentry from '@sentry/nextjs'

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config')
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config')
  }
}

// 自动捕获 Server Components / Route Handlers / proxy.ts 里逃逸出来的异常。
// Server Actions 不走这条路径(Next 不会把它们的错误交给 onRequestError)——那些需要在各自
// 的 catch 块里手动调 Sentry.captureException，见本次改动里加的那些调用点。
export const onRequestError = Sentry.captureRequestError
