// 门户课节笔记的**纯**筛选逻辑，供客户端组件（notes-list.tsx）与单元测试共用。
//
// 客户端 bundle 边界（见 tests/portal-reports-client-boundary.test.ts 的 B2 不变量）：本模块只从
// server-only 的 ./data 做 `import type`（类型擦除，无运行时依赖），绝不值导入 —— 否则会把 postgres/@auth
// 依赖链打进客户端 bundle。除类型外无任何 server 依赖，可安全被 'use client' 组件导入。
import type { PortalLessonNote } from './data'

// 「全部」哨兵 = 空串（<option value="">）。筛选状态：按班级 + 按单节课(session) + 搜索框(query)。
export interface NotesFilterState {
  sectionId: string // '' = 全部课程
  lessonId: string // '' = 全部课节；否则精确到某一节课(session)
  query?: string // '' 或省略 = 不过滤；对「班级名 + 正文」做大小写不敏感子串匹配（Figma 卡片网格的搜索框）
}

// 一个带数量徽标的筛选选项（label 已含「课程名 · 班级名」或「日期」，count 为该桶命中笔记数）。
export interface NotesFilterOption {
  id: string
  label: string
  count: number
}

// 按班级 + 单节课 + 搜索框文本筛选，三者取交集；每一维皆为空时不收窄。
export function filterNotes(
  notes: PortalLessonNote[],
  state: NotesFilterState,
): PortalLessonNote[] {
  const { sectionId, lessonId, query = '' } = state
  const q = query.trim().toLowerCase()
  return notes.filter(
    (n) =>
      (!sectionId || n.sectionId === sectionId) &&
      (!lessonId || n.lessonId === lessonId) &&
      (!q || n.sectionLabel.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)),
  )
}

// 「按课程班级」下拉选项：笔记里出现过的班级去重，各带数量徽标，按 label 升序稳定排序。
export function sectionOptions(notes: PortalLessonNote[]): NotesFilterOption[] {
  const count = new Map<string, number>()
  const label = new Map<string, string>()
  for (const n of notes) {
    count.set(n.sectionId, (count.get(n.sectionId) ?? 0) + 1)
    if (!label.has(n.sectionId)) label.set(n.sectionId, n.sectionLabel)
  }
  return [...count.entries()]
    .map(([id, c]) => ({ id, label: label.get(id) ?? id, count: c }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

// 「按单节课(session)」下拉选项：先按当前所选班级收敛（未选班级则全部），再按 lessonId 去重，各带数量徽标。
// label = 「课程名 · 班级名 · 日期」以消歧；同一班级内按日期倒序（最近课节在前，与列表主排序一致）。
export function sessionOptions(notes: PortalLessonNote[], sectionId: string): NotesFilterOption[] {
  const scoped = sectionId ? notes.filter((n) => n.sectionId === sectionId) : notes
  const count = new Map<string, number>()
  const meta = new Map<string, { label: string; date: string }>()
  for (const n of scoped) {
    count.set(n.lessonId, (count.get(n.lessonId) ?? 0) + 1)
    if (!meta.has(n.lessonId))
      meta.set(n.lessonId, { label: `${n.sectionLabel} · ${n.lessonDate}`, date: n.lessonDate })
  }
  return [...count.entries()]
    .map(([id, c]) => ({ id, label: meta.get(id)!.label, count: c, date: meta.get(id)!.date }))
    .sort((a, b) => b.date.localeCompare(a.date)) // 日期倒序
    .map(({ id, label, count }) => ({ id, label, count }))
}

// Figma「Class notes」卡片网格重设计：卡片需要一个标题 + 一段摘要，但真实 note.body 只有一段
// Markdown+LaTeX 正文，没有独立的 title/summary 字段——下面两个纯函数从 body 派生，不读/写任何新
// 字段，也不新增一次服务端查询。

const NOTE_TITLE_MAX = 40
const NOTE_EXCERPT_MAX = 90
const HEADING_LINE = /^#{1,6}[ \t]+(.+)$/m

// 去掉 Markdown 语法噪音（标题符号、粗体/斜体/行内代码/引用标记、LaTeX 公式、列表项前缀），只为
// 摘要文本服务——不是渲染，渲染仍走 MarkdownView，这里只产出纯文本预览。
//
// review-fix (2026-12-27)：原先 `-` 和 `*_`>#` 一起被当字符类整体剥除，这会吞掉正文里**任何位置**
// 的字面连字符（日期、带连字符的词……），不只是行首的列表项标记"- "。真实后果：
// `tests/e2e/portal/notes.spec.ts` 的分享流用例断言卡片摘要含 token，而 `token` 用
// `` `E2E门户公开笔记-${Date.now()}` `` 拼出——每次都带字面连字符，所以这条用例在 main 上
// 100% 复现失败（4 次独立 CI 运行，同一行同一断言），不是间歇性 flaky。列表项前缀只在行首出现，
// 所以单独用 `^[-*]\s+`（多行模式）限定，不再牵连文本中间的普通连字符。
function stripMarkdown(src: string): string {
  return src
    .replace(/\$\$?[^$]*\$\$?/g, ' ') // 行内/块级 LaTeX：$...$ 或 $$...$$
    .replace(/^[-*]\s+/gm, '') // 行首列表项前缀："- " 或 "* "
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text
}

// 卡片标题：body 以一级/二级标题开头就取该标题；否则不编造标题，退回班级名。
export function noteTitle(note: Pick<PortalLessonNote, 'body' | 'sectionLabel'>): string {
  const heading = note.body.match(HEADING_LINE)?.[1].trim()
  return truncate(heading || note.sectionLabel, NOTE_TITLE_MAX)
}

// 卡片摘要：跳过标题行，其余正文去 Markdown/LaTeX 语法后截断。
export function noteExcerpt(note: Pick<PortalLessonNote, 'body'>): string {
  const withoutHeading = note.body.replace(HEADING_LINE, '')
  return truncate(stripMarkdown(withoutHeading), NOTE_EXCERPT_MAX)
}

// review-fix (2026-12-27)：详情弹窗(note-dialog.tsx)自己的 <Heading> 已经用 noteTitle() 展示过一次
// 标题——如果再把 note.body 原样整段交给 MarkdownView 渲染，body 开头那行 `# 标题` 会被渲染成第二个
// 同文本的 heading，对无障碍树(两个同名 heading，Playwright strict-mode 直接报错)和视觉呈现都是
// 重复。这里只跳过"确实被 noteTitle() 取用了"的那一行标题，正文其余 Markdown/LaTeX 语法原样保留——
// 不是摘要，渲染仍交给 MarkdownView。body 没有标题行时（noteTitle 退回班级名）原样返回，不会误删。
export function noteBodyWithoutHeading(note: Pick<PortalLessonNote, 'body'>): string {
  return note.body.replace(HEADING_LINE, '').trim()
}
