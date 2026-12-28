import * as Sentry from '@sentry/nextjs'

// @sentry/nextjs 11 把 dataCollection 的默认值放宽了很多(官方 MIGRATION.md 的对照表):
// httpBodies 从"只记大小"变成"全量收集请求/响应体"，databaseQueryData 从 false 变成 true
// (真实 SQL 参数值)，cookies 从不收集变成收集。这三项在本项目的默认配置下,等于让这次新增的
// ~30 处 Sentry.captureException 调用点 + onRequestError 自动钩子,把请求体(如 /api/site/contact
// 的联系人姓名/电话)、DB 报错里的真实参数值、cookie 一起送去 Sentry。
//
// 下面照搬 MIGRATION.md "Preserve v10 default behavior with explicit dataCollection" 给出的
// 完整推荐值,而不是只挑本项目当前用得到的几项——genAI/queues/graphQL 现在用不到，但照抄整份
// 官方值能保证将来真的接了这些功能时不会因为当初少抄一项而在新默认值下裸奔。
// 三处 Sentry.init（server/edge/client）共用同一个对象，避免分别维护时漏改一处。
type SentryInitOptions = NonNullable<Parameters<typeof Sentry.init>[0]>

export const sentryDataCollection: SentryInitOptions['dataCollection'] = {
  userInfo: false,
  cookies: false,
  httpHeaders: {
    request: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
    response: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
  },
  httpBodies: [],
  urlQueryParams: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  graphQL: { document: false, variables: false },
}
