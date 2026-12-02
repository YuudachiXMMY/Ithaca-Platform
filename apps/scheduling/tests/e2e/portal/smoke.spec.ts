import { test, expect } from '../fixtures/test'

// Portal smoke: proves the consented parent storageState lands on content (past the consent gate) and
// sees the linked student represented on the new门户首页(统计卡/下一节课/本周课表)。
// 侧边栏「课表」导航项与数据无关、始终渲染,替代旧版 schedule-card 首页标题断言。
test.describe('Portal 入口冒烟', () => {
  test('家长登录态直达门户首页并看到关联学生课表', async ({ page, seed }) => {
    await page.goto('/portal')
    await expect(page).toHaveURL(/\/portal/)
    // exact:true —— 阶段二新增的"下载本周课表(.ics)"链接文案里也含「课表」，子串匹配会连带命中它。
    await expect(page.getByRole('link', { name: '课表', exact: true })).toBeVisible()
    // Consent already stamped in the seed → no consent gate.
    await expect(page.getByRole('heading', { name: '数据处理告知与同意' })).toHaveCount(0)
    // 新首页把学生姓名渲染进"下一节课"卡片或本周课表面板(取决于当天是否有排课),
    // 不再是旧版 "<name> 的课表" 文案。
    await expect(page.getByText(seed.studentA.name).first()).toBeVisible()
  })
})
