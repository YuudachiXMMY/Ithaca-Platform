import { describe, it, expect } from 'vitest'
import {
  filterNotes,
  sectionOptions,
  sessionOptions,
  noteTitle,
  noteExcerpt,
  noteBodyWithoutHeading,
} from '@/app/portal/notes/filter'
import type { PortalLessonNote } from '@/app/portal/notes/data'

// 门户课节笔记「按课程班级 + 单节课(session)」客户端筛选的行为规格（纯函数，无 DB）。这是本次 change-feature 的
// 期望新行为：notes 页从「无筛选、纯倒序列表」变为「双维度筛选 + 选项数量徽标 + 选课程后 session 选项收敛」。
//
// 本次（Figma「Class notes」卡片网格重设计）追加的期望新行为：
//   1) 卡片需要一个「标题」和一段「摘要」——真实 note.body 只有一段 Markdown+LaTeX 正文，没有独立的
//      title/summary 字段，所以这两者必须从 body 派生（纯函数，不读/写任何新字段）。
//   2) 新增搜索框——filterNotes 的 query 维度，对「班级名 + 正文」做大小写不敏感的子串匹配。

const note = (
  o: Partial<PortalLessonNote> & Pick<PortalLessonNote, 'id' | 'lessonId' | 'sectionId'>,
): PortalLessonNote => ({
  sectionLabel: '课程 · 班级',
  lessonDate: '2026-09-01',
  body: '笔记正文',
  ...o,
})

// 两个班级：sec_a（两节课 l1/l2）、sec_b（一节课 l3）。
const notes: PortalLessonNote[] = [
  note({
    id: 'n1',
    lessonId: 'l1',
    sectionId: 'sec_a',
    sectionLabel: '数学 · A班',
    lessonDate: '2026-09-10',
  }),
  note({
    id: 'n2',
    lessonId: 'l1',
    sectionId: 'sec_a',
    sectionLabel: '数学 · A班',
    lessonDate: '2026-09-10',
  }),
  note({
    id: 'n3',
    lessonId: 'l2',
    sectionId: 'sec_a',
    sectionLabel: '数学 · A班',
    lessonDate: '2026-09-17',
  }),
  note({
    id: 'n4',
    lessonId: 'l3',
    sectionId: 'sec_b',
    sectionLabel: '英语 · B班',
    lessonDate: '2026-09-12',
  }),
]

describe('门户课节笔记筛选 — 按课程班级', () => {
  it('空 sectionId + 空 lessonId 返回全部', () => {
    expect(filterNotes(notes, { sectionId: '', lessonId: '' })).toHaveLength(4)
  })

  it('按 sectionId 收敛到该班级', () => {
    const r = filterNotes(notes, { sectionId: 'sec_a', lessonId: '' })
    expect(r.map((n) => n.id)).toEqual(['n1', 'n2', 'n3'])
  })

  it('sectionOptions 去重并带正确数量徽标', () => {
    const opts = sectionOptions(notes)
    expect(opts).toEqual([
      { id: 'sec_a', label: '数学 · A班', count: 3 },
      { id: 'sec_b', label: '英语 · B班', count: 1 },
    ])
  })
})

describe('门户课节笔记筛选 — 按单节课(session)', () => {
  it('按 lessonId 精确到某一节课（跨该节课的多条笔记）', () => {
    const r = filterNotes(notes, { sectionId: '', lessonId: 'l1' })
    expect(r.map((n) => n.id)).toEqual(['n1', 'n2'])
  })

  it('班级 + 单节课组合取交集', () => {
    const r = filterNotes(notes, { sectionId: 'sec_a', lessonId: 'l2' })
    expect(r.map((n) => n.id)).toEqual(['n3'])
  })

  it('未选班级时 sessionOptions 列出全部课节，按日期倒序、带数量徽标', () => {
    const opts = sessionOptions(notes, '')
    expect(opts.map((o) => o.id)).toEqual(['l2', 'l3', 'l1']) // 09-17, 09-12, 09-10
    const l1 = opts.find((o) => o.id === 'l1')!
    expect(l1.count).toBe(2)
    expect(l1.label).toBe('数学 · A班 · 2026-09-10')
  })

  it('选中班级后 session 选项收敛到该班级', () => {
    const opts = sessionOptions(notes, 'sec_a')
    expect(opts.map((o) => o.id)).toEqual(['l2', 'l1'])
    expect(opts.every((o) => o.label.startsWith('数学 · A班'))).toBe(true)
  })
})

describe('门户课节笔记筛选 — 搜索框(query)', () => {
  const searchable: PortalLessonNote[] = [
    note({
      id: 's1',
      lessonId: 'l1',
      sectionId: 'sec_a',
      sectionLabel: '数学 · A班',
      body: '# 本周重点\n\n分数加减法练习。',
    }),
    note({
      id: 's2',
      lessonId: 'l2',
      sectionId: 'sec_b',
      sectionLabel: '英语 · B班',
      body: '# Reading comprehension\n\n精读短文，做词汇笔记。',
    }),
  ]

  it('空 query 不收窄结果', () => {
    expect(filterNotes(searchable, { sectionId: '', lessonId: '', query: '' })).toHaveLength(2)
  })

  it('query 命中正文时只保留命中的笔记（大小写不敏感）', () => {
    const r = filterNotes(searchable, { sectionId: '', lessonId: '', query: 'READING' })
    expect(r.map((n) => n.id)).toEqual(['s2'])
  })

  it('query 命中班级名时也保留该笔记', () => {
    const r = filterNotes(searchable, { sectionId: '', lessonId: '', query: '数学' })
    expect(r.map((n) => n.id)).toEqual(['s1'])
  })

  it('query 与 sectionId/lessonId 取交集', () => {
    const r = filterNotes(searchable, { sectionId: 'sec_b', lessonId: '', query: '笔记' })
    expect(r.map((n) => n.id)).toEqual(['s2'])
  })

  it('未传 query 时行为等同空字符串（向后兼容旧调用方）', () => {
    expect(filterNotes(searchable, { sectionId: '', lessonId: '' })).toHaveLength(2)
  })
})

describe('门户课节笔记卡片 — 从 Markdown 正文派生标题/摘要（Figma「Class notes」卡片网格重设计）', () => {
  it('body 以一级/二级标题开头时，标题取该行标题文本', () => {
    const n = note({
      id: 'n1',
      lessonId: 'l1',
      sectionId: 'sec_a',
      body: '# 本周重点\n\n正文内容。',
    })
    expect(noteTitle(n)).toBe('本周重点')
  })

  it('body 没有标题行时，标题退回班级名（不编造标题）', () => {
    const n = note({
      id: 'n1',
      lessonId: 'l1',
      sectionId: 'sec_a',
      sectionLabel: '数学 · A班',
      body: '没有标题的一段正文。',
    })
    expect(noteTitle(n)).toBe('数学 · A班')
  })

  it('标题过长时按上限截断并加省略号', () => {
    const n = note({
      id: 'n1',
      lessonId: 'l1',
      sectionId: 'sec_a',
      body: `# ${'很长的标题文本'.repeat(10)}\n\n正文。`,
    })
    const title = noteTitle(n)
    expect(title.endsWith('…')).toBe(true)
    expect(title.length).toBeLessThan(50)
  })

  it('摘要跳过标题行，去除 Markdown/LaTeX 语法并折叠空白', () => {
    const n = note({
      id: 'n1',
      lessonId: 'l1',
      sectionId: 'sec_a',
      body: '# 本周重点\n\n含**加粗**与公式 $E=mc^2$ 的\n正文。',
    })
    expect(noteExcerpt(n)).toBe('含加粗与公式 的 正文。')
  })

  it('摘要保留正文里字面的连字符，只剥除行首的列表项前缀（回归：曾把所有连字符当语法噪音剥除）', () => {
    const n = note({
      id: 'n1',
      lessonId: 'l1',
      sectionId: 'sec_a',
      body: '# 标题\n\n- 列表项一\n含连字符的 token-12345 与日期 2026-01-01。',
    })
    expect(noteExcerpt(n)).toBe('列表项一 含连字符的 token-12345 与日期 2026-01-01。')
  })

  it('详情弹窗正文：跳过已被 noteTitle() 取用的标题行，其余 Markdown/LaTeX 语法原样保留（回归：弹窗曾把标题渲染两遍）', () => {
    const n = note({
      id: 'n1',
      lessonId: 'l1',
      sectionId: 'sec_a',
      body: '# 本周重点\n\n含**加粗**与公式 $E=mc^2$ 的正文。',
    })
    expect(noteBodyWithoutHeading(n)).toBe('含**加粗**与公式 $E=mc^2$ 的正文。')
  })

  it('详情弹窗正文：body 没有标题行时原样返回（noteTitle 退回班级名，没有重复可言）', () => {
    const n = note({
      id: 'n1',
      lessonId: 'l1',
      sectionId: 'sec_a',
      body: '没有标题的一段正文。',
    })
    expect(noteBodyWithoutHeading(n)).toBe('没有标题的一段正文。')
  })

  it('摘要过长时按上限截断并加省略号', () => {
    const n = note({
      id: 'n1',
      lessonId: 'l1',
      sectionId: 'sec_a',
      body: `# 标题\n\n${'很长的正文内容。'.repeat(20)}`,
    })
    const excerpt = noteExcerpt(n)
    expect(excerpt.endsWith('…')).toBe(true)
    expect(excerpt.length).toBeLessThanOrEqual(91)
  })
})
