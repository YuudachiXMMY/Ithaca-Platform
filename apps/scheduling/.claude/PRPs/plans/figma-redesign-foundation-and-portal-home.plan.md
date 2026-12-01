# Plan: UI/UX 改造 —— 地基 + 门户首页(对齐 Figma 重设计稿)

## Summary

把排课系统的视觉系统(设计 token、字体、基础组件库、侧边栏+顶栏布局外壳)对齐到用户提供的 Figma 重设计稿
("Ithaca Course System"),并把 Figma 稿唯一具体画出来的场景——门户首页(家长/学生视角)——按稿精修到位。
其余页面(dashboard/teach/site 等)只继承新外壳的全局基调,内部组件留给后续迭代;排课日历
(`dashboard/schedule/calendar.tsx`,现用 FullCalendar)本次完全不动。

## Metadata

- **Complexity**: Large(新设计系统 + 新依赖 + 两套布局外壳迁移 + 门户首页重建;预计 ~25 个文件,含新建与修改)
- **Source**: 用户在当前对话中提供的 Figma Make 链接(`figma.com/make/PQgR9olucARcen4Nf4DKtc`),经读取源码
  (`tokens.css`/`portal-layout.css`/`portal-brand.css`/`ui.tsx`/`plans/ithaca-portal-roadmap.md`)和两轮代码库
  探索后产出此计划。不是从现有 PRD 的某个 phase 派生。
- **Status**: 已与用户确认范围与关键决策(见下),尚未开始实现。
- **此文档用途**: 供后续实现时直接执行,减少重新探索成本。实现前建议先用 `codegraph_explore` 或读取下文
  "关键文件"里列出的文件确认它们没有在计划产出后发生变化。

## Context

用户提供的 Figma 链接不是静态视觉稿,而是一个 Figma Make 导出的全栈原型源码(Next.js + Payload CMS + demo
角色切换数据)。读取其源码后确认:

- 它完整定义了一套新设计系统:品牌蓝 `#1c5a8c` + 藏青辅助色 `#272f6b` + 金色点缀、Manrope/Inter/IBM Plex Mono
  字体、6/12/20px 圆角与阴影 token、**侧边栏(260px)+ 顶栏**的整体布局骨架、以及一套很薄的组件风格(Button/Badge/
  Panel/Avatar 等)。
- 但它**只具体画出了一个功能场景**:门户首页(家长/学生视角——统计卡片、"下一节课"卡片、本周课表面板、学习进度
  面板、家长动态面板)。其余真实系统里的十几个路由(排课日历、课程管理、教师工作台、调课审批、官网后台等)在
  Figma 稿里都没有对应画面。

而真实的 `apps/scheduling` 目前:

- **完全没有**组件库(无 shadcn/Radix)、设计 token(颜色全是裸写的 Tailwind neutral/red/green/amber)、图标库、
  `clsx`/`cva` 类工具、Web Font(系统字体栈)。
- `dashboard`(员工)和 `portal`(家长/学生)两套布局都是最简单的 `header + main` 单栏结构,没有侧边栏先例
  (唯一例外是 `dashboard/teach/layout.tsx` 已有的两栏结构,可以参考)。
- 是一个真实生产中的多租户 SaaS,有严格的租户隔离(`forTenant(ctx)`)、门户行级范围(`portalLink` +
  `resolveLinkedStudentIds`)、同意门(`ConsentGate`)、`no-store` 缓存规则等硬约束,见
  `apps/scheduling/AGENTS.md`。

跟用户确认后锁定的范围和几个关键决策:

1. **本次只做"地基 + 门户首页"**:建设计 token + 字体 + 基础组件库 + 两套新布局外壳(侧边栏+顶栏,替换
   dashboard 和 portal 现有的 header+main),并把 Figma 稿唯一画出来的门户首页按稿精修到位。dashboard/teach/
   site 等其余页面只需要能正常套进新外壳(继承侧边栏+顶栏+新字体/颜色/圆角/阴影基调),内部组件暂不逐页精修,
   留给后续迭代。
2. **排课日历(`dashboard/schedule/calendar.tsx`,现用 FullCalendar)本次完全不动**。用户已明确:以后要换成
   贴合 Figma 像素还原的自制周视图组件(而不是给 FullCalendar 套色),但那是独立的高风险专项,这次只需要保证
   套上新外壳后它还能正常渲染,不碰它的代码/视觉。
3. **侧边栏的 workspace-switcher**(Figma 稿里是多工作区/角色切换下拉):真实系统一个账号只绑一个
   `tenantId`,没有同一账号切工作区的概念。保留视觉占位(显示当前身份/机构的静态文字),但不做成可点击的切换
   下拉,不新增状态或查询。
4. **门户首页"学习进度/出勤完成度"面板的数据源**:选择只读**已审核通过**的进度报告快照
   (`progressReport.statsSnapshot`),与系统现有"草稿→审核→锁定才给家长看"的产品原则保持一致,不新开一条绕过
   审核直查 `attendance` 表的路径。代价是机构还没审核过任何报告时,这块面板会显示空态——这是经过确认的取舍。

## 不做的事(及原因)

| 排除项 | 原因 |
|---|---|
| 排课日历重做 | 用户已明确是独立专项,工作量大、回归风险高(拖拽改期/循环排课等现有交互要重新实现),不属于这次地基范围 |
| dashboard/teach/site 等页面逐页精修 | Figma 稿没画这些页面,没有验收标准;只让它们继承新外壳的全局字体/颜色/圆角/阴影,内部组件留给后续迭代 |
| 权限模型修正(`requirePermission`→`requirePagePermission`) | 这是全仓库一致的现状(不是疏漏),混入这次视觉改造会让改动意图不纯,鉴权改错的后果比视觉出错严重,应单独立项 |
| 移动端带滑入动画的侧边栏抽屉 | 地基阶段验收标准是"能用",先用静态展开的底部 tab bar 占位,动画留后续迭代 |
| workspace-switcher 真实的多租户/角色切换 | 真实系统不存在这个业务场景,见上方决策 3 |

## 实现方案

### 1. 设计 token(`apps/scheduling/src/app/globals.css`)

**不删除、不整体覆盖**现有内容(保留 `@layer base` 的 focus/transition/press 规则、`.cs-fade-in`/
`.cs-slide-in-right`/`.cs-enter-*`、`.fc`、`.markdown-body` 这几块——分别是 lesson-detail 侧滑面板、
FullCalendar、笔记 Markdown 渲染专用,不能删)。

- 新增一段 `:root { ... }` 原始 token(放在 `@import "tailwindcss";` 之后),变量名照抄 Figma 源文件
  `tokens.css`:`--brand-primary`(`#1c5a8c`)及其 `-50..900` 色阶、`--brand-secondary`(`#272f6b`)、
  `--brand-primary-soft`、`--accent-gold`/`--gold-text`、`--bg`/`--surface`/`--border`/`--border-strong`、
  `--ink`/`--ink-muted`/`--ink-subtle`、`--success`/`--warning`/`--critical`、
  `--radius-sm/md/lg/pill`、`--shadow-sm/md`、`--focus-ring`、`--sidebar-width: 260px`。
  **色阶的中间值(50/100/200/300/400/600/700/800/900)必须原样取自 Figma 源文件,不要臆造。**
- 在现有 `@theme { --font-sans: ... }` 块基础上扩充(用 `@theme inline` 让新 key 保持对 `:root` 的引用,
  为以后换色/暗色模式留口子):`--color-brand(-50..900)`、`--color-brand-secondary`、`--color-surface`、
  `--color-page`、`--color-line`/`--color-line-strong`、`--color-ink`/`--color-ink-muted`/`--color-ink-subtle`、
  `--color-success`/`--color-warning`/`--color-critical`、`--font-display`、`--font-mono`、
  `--radius-sm/md/lg`(覆盖 Tailwind 默认值)、`--radius-pill`(新 key)、`--shadow-sm/md`(覆盖默认值)、
  `--text-h1/h2/h3`(含 line-height)。另加 `@utility bg-brand-gradient { background: var(--brand-gradient); }`。
- **已知副作用,需要接受**:`--radius-sm/md/lg` 和 `--shadow-sm/md` 是 Tailwind 内置 key,重定义后**全局**生效
  (包括本次不改的其它页面里用到 `rounded-md`/`shadow-sm` 的地方)。这正是"继承新基调"的自然结果,不是 bug。
  `--color-success/warning/critical` 等是全新 key,不影响现有裸写的 `red-500`/`neutral-200` 等。
- 把 `:focus-visible { outline: 2px solid var(--color-neutral-900); ... }` 改成
  `box-shadow: var(--focus-ring); outline: none;`,焦点环品牌化。
- 实现后用对比度工具抽查 `ink-muted`/`ink-subtle` 对 `surface`/`bg`、`gold-text` 对 `surface`、`warning`
  对 `surface` 是否过 WCAG AA——`brand-50/100` 系列只能当背景,不能当文字色。

### 2. Web Font(`apps/scheduling/src/app/layout.tsx`)

当前根布局很薄,无任何 `next/font` 使用。用 `next/font/google` 加载 Manrope(500/600/700/800)、Inter、
IBM_Plex_Mono(400/500),各自导出一个 CSS 变量,挂在 `<html className={...}>` 上。然后在 `globals.css` 里
**原地替换**(不要新增第二个声明)现有 `--font-sans` 的值,改成 `var(--font-inter), "Noto Sans SC",
"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Segoe UI", sans-serif`,新增
`--font-display: var(--font-manrope), "Noto Sans SC", ...` 和 `--font-mono: var(--font-plex-mono), ui-monospace, ...`——
中文字符始终走现有回退链,只有 Latin 字形换新字体。`next/font/google` 是构建期自托管,不产生运行期对外请求。

### 3. 基础组件库(新增 `apps/scheduling/src/components/ui/`)

| 文件 | 导出 | 要点 |
|---|---|---|
| `button.tsx` | `Button` + variant(primary/secondary/text) | 强制 `type="button"`,variant 决定视觉,className 只追加不冲突的布局类 |
| `badge.tsx` | `Badge({tone})` | tone: neutral/success/warning/critical,对应 Figma 的 tag/badge |
| `panel.tsx` | `Panel` | `rounded-md border border-line bg-surface shadow-sm` 的 `<section>` |
| `field.tsx` | `Input`/`Select`/`Textarea`/`Label` | 原生元素 + 基础样式 + className 透传 |
| `anchor.tsx` | `Anchor` | 包 `next/link`,重置默认下划线/蓝色 |
| `heading.tsx` | `Heading({level})` | 渲染 h1~h4,套 `font-display` + `text-h1/h2/h3` |
| `avatar.tsx` | `Avatar({name,src?,size?})` | 头像图或姓名首字母圆形兜底 |
| `icon-button.tsx` | `IconButton({icon,label,badge?})` | 强制 `aria-label` |

新增 `src/lib/cn.ts`(5 行纯函数,不是组件,放纯工具的位置):
```ts
export function cn(...inputs: Array<string | false | null | undefined>): string {
  return inputs.filter(Boolean).join(' ')
}
```
**不引入 `clsx`/`tailwind-merge`**——组件设计上统一走"封闭 variant/tone enum 决定视觉,className 只追加不冲突
的布局/间距类"的约束,从源头规避 className 覆盖冲突,手写 5 行函数够用。

新增依赖:`lucide-react`(图标库,和 Figma 稿本身的选择一致;当前仓库零图标库,需要先决定引入这个而不是手写 SVG)。

### 4. AppShell(新增 `apps/scheduling/src/components/shell/`)

| 文件 | 类型 | 职责 |
|---|---|---|
| `nav-types.ts` | 类型 | `NavEntry { href, label, icon, activeMatch?, count? }`、`NavSection { label?, items }` |
| `nav-item.tsx` | Client | 单个 `<Link>`,复刻现有 `nav-links.tsx` 的 active 判定(prefix/exact),渲染图标+文字+可选未读角标 |
| `nav-section.tsx` | Server | 渲染一组 `NavItem` + 可选小标题 |
| `sidebar.tsx` | Server | brand 区 → workspace 占位(纯文字,见决策 3) → `NavSection[]` → 底部账户区 |
| `topbar.tsx` | Server | breadcrumb/title + actionsSlot(通知铃等) |
| `account-button.tsx` | Client(`authClient.useSession()`) | 读 `session.user.{name,email,image}` 渲染头像+姓名,内部复用现有 `src/app/dashboard/logout-button.tsx` 做登出 |
| `mobile-nav.tsx` | Client | 移动端顶条 + 底部 tab bar + 无动画"更多"展开(不复用 `cs-slide-in-right`,那组动画专属 lesson-detail) |
| `app-shell.tsx` | Server | 拼装 `.sidebar` + `.main-shell`(`.topbar` + `.main-content`) + 响应式隐藏的 `MobileNav` |

**关键设计**:`AppShell` 对 dashboard/portal 一无所知,只接收 `nav: NavSection[]`、`title`、`accountSlot?`、
`children`。权限/未读数判断逐行保留在各自 `layout.tsx` 里算好再组装成 `NavSection[]` 传入,不删减、不新增判断
条件。

**响应式**(Tailwind 默认断点,刚好对上 Figma 的 768/1024):`≥1024px` 完整侧边栏 260px;`768-1023px`
收窄为 82px 图标栏(纯 CSS 隐藏文字标签);`<768px` 侧边栏 `hidden`,改用 `MobileNav`。本次不做动画抽屉。

**ConsentGate 套法**:`portal/layout.tsx` 的 `needsConsent` 判断原样保留,三元表达式
`{needsConsent ? <ConsentGate/> : children}` 原样作为 `children` 传给 `AppShell`——`AppShell` 把 `children`
渲染进 `.main-content`,`ConsentGate` 是 `fixed inset-0` 浮层,不依赖外层容器,零影响。

### 5. `dashboard/layout.tsx` + `_nav/nav-links.tsx` 迁移

现状(已读取):`dashboard/layout.tsx` 算出 `canManageUsers`/`canManageSite`/`unreadCount` 传给
Client Component `NavLinks`(`usePathname` 判 active,`bg-red-500` 未读圆点)。

- 新建 `src/app/dashboard/_nav/nav-items.ts`:`buildDashboardNav({canManageUsers, canManageSite,
  unreadCount}): NavSection[]`,逐条翻译现有 9 个导航项的条件渲染(含"教务工作台/课程/报告"这三个**各自独立
  渲染**的入口,不要塞进默认收起的二级菜单)。
- `dashboard/layout.tsx` 保留三行权限判断,新增 `const nav = buildDashboardNav(...)`,渲染换成
  `<AppShell nav={nav} title="课程排课系统" accountSlot={<AccountButton/>}>{children}</AppShell>`。
- 确认 `nav-links.tsx` 仅被 `dashboard/layout.tsx` 引用后删除它。

**硬约束(保护现有 e2e,不要碰)**:`tests/e2e/dashboard/smoke.spec.ts` 用精确可访问名+href 断言了
排课/用户管理/课程/报告/改期申请/通知/日历订阅 这 7 个链接。新 `NavItem` 必须渲染成**始终在 DOM 里的真
`<a href>`**(视觉上可以用缩进/muted 表达层级,不能做成默认收起的二级菜单/依赖 hover 展开)。遵守这条,
`dashboard/smoke.spec.ts` 不需要改动。

### 6. `portal/layout.tsx` 迁移

现状(已读取,见本文件末尾"关键文件"引用的源文件):并行读 `portalLink`(算 `needsConsent`)+
`unreadCountForUserCore`,渲染 6 个固定导航项(课表/改期申请/课节笔记/进度报告/通知/账户)+ `LogoutButton` +
`ConsentGate` 三元 + 隐私政策 footer。

- 新建 `src/app/portal/_nav/nav-items.ts`:`buildPortalNav(unreadCount): NavSection[]`,6 项顺序与现状一致。
- `getAuthContext`/角色重定向/`portalLink` 读取/`unreadCountForUserCore` 全部原样保留,渲染换成
  `<AppShell nav={buildPortalNav(unread)} title="课程门户" accountSlot={<AccountButton/>}>{needsConsent ? <ConsentGate/> : children}</AppShell>`。
- 隐私政策链接移入侧边栏底部区域(Figma 的 `.sidebar-bottom` 本来就有帮助类入口的位置)。

### 7. 门户首页重建(`apps/scheduling/src/app/portal/page.tsx` 及新文件)

**不能破坏的复用边界**:
- `getPortalSchedule(ctx)`(`src/app/portal/data.ts`)**同时被** `/portal/page.tsx` 和
  `/portal/reschedule/page.tsx` 使用,**不改它的签名/返回形状**,新首页继续调用它。
- `src/lib/schedule-card.tsx`(`ScheduleCard`/`CardData`)**不能动**——同时被 `/s/[token]` 公开分享页(RSC)
  和 PNG 导出管线(`src/lib/schedule-card-render.tsx`,Playwright)共用,全部内联 `style`,没有 stylesheet
  环境。首页"下一节课"卡片必须是**全新**的 Tailwind 组件,不复用它,也不复用将被退休的
  `src/app/portal/schedule-cards.tsx`。

新建文件:
```
src/app/portal/home-view.ts     纯函数(可单测):从 PortalCard[] 派生 nextLesson/lessonsOnDay/weekDays
src/app/portal/home-data.ts     新加载器:getPortalLearningProgress(ctx) —— 见下
src/app/portal/_home/
  ├─ greeting-header.tsx        eyebrow(mono 字体+今日日期)+ 问候语 h1 + date-label
  ├─ student-filter.tsx         多孩子筛选 chips(用 ?child= query,纯 <Link>,零客户端 JS)
  ├─ stats-grid.tsx             4 张统计卡
  ├─ up-next-card.tsx           "下一节课"大卡片(品牌浅色背景)
  ├─ schedule-panel.tsx         本周课表面板(7 个 day-button 用 ?day= query + 课节行列表)
  ├─ learning-panel.tsx         学习进度面板(进度条,按科目)
  └─ updates-panel.tsx          家长动态(通知只读简化版)
```

`getPortalLearningProgress(ctx): Promise<SubjectProgress[]>`(`home-data.ts`,**按已确认的方案 B**):
`requireConsent(ctx)` → `resolveLinkedStudentIds(ctx)`(空则 `return []`)→ 单表 `forTenant(ctx).select(
progressReport, and(inArray(studentId, ids), eq(status, 'approved')))`(`forTenant` 不支持 join,这条和
`getPortalReports`——`src/app/portal/reports/data.ts`——的查询形状同构,但不改那个文件)→ 按
`studentId`(+科目)取**最新一份**已审核报告,读其 `statsSnapshot.attendance`(审核时冻结的快照,字段已在
`src/db/schema/progress-report.ts` 确认存在)→ 映射成 `SubjectProgress[]`。权限复用门户已持有的
`report:['read']`,不新增权限面、不碰 `attendance` 表。机构还没有任何已审核报告时返回 `[]`,`learning-panel`
显示"暂无数据"空态(不显示 0% 进度条,避免误导)。

`home-view.ts` 的派生函数全部基于已经拿到的 `PortalCard[]`(`cards.flatMap(c => c.lessons.map(l =>
({...l, studentId:c.studentId, studentName:c.studentName})))` 排序/过滤),**不发新查询**,日期/时区统一走
`luxon` + `src/lib/timezone.ts` 的 `APP_TIME_ZONE`,不引入第二套日期库。

通知面板直接调已有 `listNotifications(ctx)`(`src/app/portal/notifications/data.ts`,内部已 `requireConsent`),
`.slice(0, 5)` 取最近几条,渲染成只读简化版(不需要标记已读交互,复用 `NotificationRow` 类型即可)。

`page.tsx` 的最终职责:
```
ctx = requireAuthContext(); requirePermission(ctx, { lesson: ['read'] })   // 不变
{ child, day } = await searchParams
[cards, progress, notifications] = Promise.all([
  getPortalSchedule(ctx),
  getPortalLearningProgress(ctx),
  listNotifications(ctx).then(rows => rows.slice(0, 5)),
])
// home-view.ts 派生 next/week/stats,渲染 _home/* 七个组件
```

空状态:无关联学生(`cards.length===0`,现状已有判断)→ 整页退化成居中空态,不渲染统计卡等空壳;有学生但近期
无课 → "下一节课"卡片和课表面板各自显示空态行;无通知 → "暂无动态";无已审核报告 → "暂无数据"。

### 8. 验证

- `npm run check`(typecheck + lint)——覆盖新组件 props 类型、`forTenant` 单表限制误用(join 会直接编译报错)。
- **必改的 e2e**:`tests/e2e/portal/smoke.spec.ts` 当前断言 `getByRole('heading',{name:'课表'})` 和
  `getByText('${seed.studentA.name} 的课表')`(后者是 `schedule-card.tsx` 的内联渲染文案)。新首页不再是这个
  结构,这两条断言必然失效,需要改成断言新首页的问候语标题 + 学生姓名出现在新课表面板/下一节课卡片里(具体文案
  等组件定稿后再填,可参考 `tests/e2e/AUTHORING.md` 优先用可见文本断言)。
- `tests/e2e/dashboard/smoke.spec.ts` 理论上不需要改(前提是第 5 节的硬约束被遵守),实现完成后仍要跑一次确认。
- **回归重点**:新 AppShell 引入 `fixed` 侧边栏+顶栏,完成 dashboard 迁移后完整跑一遍
  `tests/e2e/dashboard/` 目录现有全部 spec——不是测新功能,是确认套壳本身没有遮挡/裁切旧页面里的可交互元素
  (尤其是 `dashboard/schedule` 的 FullCalendar 工具条,这类布局回归和具体页面代码无关,容易被漏掉)。
- 响应式人工检查:浏览器 DevTools 切 `>1024px`/`768-1023px`/`<768px` 三档,过一遍 `/dashboard/schedule`(内容
  最密集)和 `/portal`(新首页)。
- `curl -I` 抽查 `/portal` 响应头,确认 `Cache-Control: private, no-store` 未受影响(本次不碰
  `next.config.ts` 的 `headers()`,理论上不受影响,抽查是心理确认)。

## 实施顺序

1. Token + 字体(`globals.css` + `layout.tsx`)→ `npm run dev` 肉眼过一遍任意现有页面确认全局变化符合预期。
2. 基础组件库(`src/lib/cn.ts` + `src/components/ui/*`)+ 加 `lucide-react` 依赖。
3. AppShell 骨架(`src/components/shell/*`),先拿假数据验证三档响应式断点。
4. `dashboard/layout.tsx` 迁移 + 删 `nav-links.tsx` → 跑 `dashboard/smoke.spec.ts` 确认不改一行就过,再跑其余
   dashboard e2e spec 确认无遮挡回归。
5. `portal/layout.tsx` 迁移,`ConsentGate`/`children` 三元原样套进 `children` 插槽。
6. 门户首页重建:`home-view.ts`(可先写 vitest 单测)→ `home-data.ts` → `_home/*` 七个组件 → 重写 `page.tsx`。
7. 验证收口:`npm run check`;改 `tests/e2e/portal/smoke.spec.ts` 两条断言;跑全量 `npm run test:e2e`;三档
   响应式人工检查;`curl -I` 抽查缓存头。

## 关键文件

- `apps/scheduling/src/app/globals.css`、`apps/scheduling/src/app/layout.tsx`
- `apps/scheduling/src/app/dashboard/layout.tsx`、`apps/scheduling/src/app/dashboard/_nav/nav-links.tsx`
- `apps/scheduling/src/app/portal/layout.tsx`、`apps/scheduling/src/app/portal/page.tsx`、
  `apps/scheduling/src/app/portal/data.ts`
- `apps/scheduling/src/db/tenant.ts`(`forTenant` 约束,新查询必须遵守)
- `apps/scheduling/src/db/schema/progress-report.ts`(`statsSnapshot` 字段)
- `apps/scheduling/src/lib/schedule-card.tsx`(禁止修改,仅作数据/字段参考)
- `apps/scheduling/tests/e2e/portal/smoke.spec.ts`(必改)、`apps/scheduling/tests/e2e/dashboard/smoke.spec.ts`(保护)

## Figma 源文件参考(供实现时复核色值/布局细节)

实现时需要原样取值而非凭记忆复述的部分(Token 色阶中间值、布局类名的精确像素),应重新通过 Figma MCP 读取:
- `fileKey`: `PQgR9olucARcen4Nf4DKtc`(Figma Make 文件,`get_design_context` 的 `nodeId` 固定传 `0:1`)
- 关键源文件路径(`file://figma/make/source/PQgR9olucARcen4Nf4DKtc/...`):
  `src/styles/tokens.css`、`src/styles/portal-brand.css`、`src/styles/portal-layout.css`、
  `src/components/ui.tsx`、`plans/ithaca-portal-roadmap.md`
