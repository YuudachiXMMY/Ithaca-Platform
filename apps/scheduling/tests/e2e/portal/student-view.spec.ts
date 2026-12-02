import { test, expect } from '../fixtures/test'
import { authStatePath } from '../fixtures/seed-constants'

// Student portal login (linked to studentA, pre-consented in the seed). Parity with the parent smoke:
// the consented student lands directly on 「课表」 with their own schedule card and never sees the
// consent gate.
test.describe('Portal 学生视图', () => {
  test.use({ storageState: authStatePath('student') })

  test('学生登录态直达「课表」并看到本人课表卡片', async ({ page, seed }) => {
    await page.goto('/portal')
    await expect(page).toHaveURL(/\/portal/)
    // 侧边栏「课表」导航项始终渲染(与数据无关)。exact:true —— 阶段二新增的"下载本周课表(.ics)"
    // 链接文案里也含「课表」，子串匹配会连带命中它。
    await expect(page.getByRole('link', { name: '课表', exact: true })).toBeVisible()

    // Pre-consented → the consent gate is never rendered.
    await expect(page.getByRole('heading', { name: '数据处理告知与同意' })).toHaveCount(0)

    // 新首页把学生姓名渲染进"下一节课"卡片或本周课表面板(取决于当天是否有排课)。
    await expect(page.getByText(seed.studentA.name).first()).toBeVisible()
  })
})
