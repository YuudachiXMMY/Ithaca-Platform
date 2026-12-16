import { test, expect, type Page } from '../fixtures/test'

// Courses area (project `staff`, default owner storageState → full course:* + lesson:create +
// enrollment perms). The four steps chain (create course → add a section in it → enroll a student →
// archive/restore), so they run `serial` against the shared backend (workers:1). Names are timestamped
// once so re-runs and other specs never collide, and each step asserts on ITS OWN row, never a global
// count. Course/section mutations here are plain Server Actions (POST current URL + Next-Action) — we
// assert on the resulting visible UI change, not a semantic REST response.
const stamp = Date.now()
const courseTitle = `E2E临时课程-${stamp}`
const sectionName = `E2E临时班级-${stamp}`
const CAPACITY = 5

// --- spec-local locator helpers (no shared Page Object per AUTHORING.md) ---------------------------
// An active course renders as a `Panel` (`<section className="... p-4">`, see
// src/components/ui/panel.tsx) containing its <h3> title. The always-open top create form and the
// inline edit form render the same Panel/`p-4` combo but carry NO course-title text, so filtering by
// the unique title pins exactly the card we created.
function courseCard(page: Page) {
  return page.locator('section.p-4').filter({ hasText: courseTitle })
}

function todayISODate(): string {
  // term start = today; leaving 学期结束 empty gives materializeSection a +16-week horizon, so at least
  // one weekly occurrence is guaranteed to generate regardless of which weekday we pick.
  return new Date().toISOString().slice(0, 10)
}

test.describe.serial('课程管理（课程 / 班级 / 花名册 / 归档恢复）', () => {
  test('创建课程：顶部表单填写唯一名称 → 添加课程，课程卡片出现', async ({ page }) => {
    await page.goto('/dashboard/courses')
    await expect(page.getByRole('heading', { name: '课程&班级管理', exact: true })).toBeVisible()

    // On a fresh page only the top create form is open (existing courses collapse to an 编辑 button),
    // so the placeholder + 添加课程 button are unique.
    await page.getByPlaceholder('课程名称（如 高一数学）').fill(courseTitle)
    await page.getByRole('button', { name: '添加课程' }).click()

    await expect(page.getByRole('heading', { name: courseTitle, exact: true })).toBeVisible()
  })

  test('新建班级：班级名 + 时段(周三/时间/时长) + 容量 + 学期开始 → 生成课节', async ({ page }) => {
    await page.goto('/dashboard/courses')
    const card = courseCard(page)

    // Figma redesign（course-classes-dialog.tsx）把「+ 新建班级」从课程卡片搬进了点「管理班级」才
    // 弹出的班级列表窗口。
    await card.getByRole('button', { name: '管理班级' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: '+ 新建班级' }).click()
    await dialog.getByPlaceholder('班级名称（如 周一班）').fill(sectionName)

    // One meeting slot. 周三(WE) @ 07:00, default 60 分 — an early, unusual slot to steer clear of any
    // teacher lessons the owner might collide with (a conflict would just skip that occurrence).
    // Target the weekday select by its accessible name (含「星期」) rather than positional .first():
    // CR2 added a 授课教师 <select> before the meeting rows for whole-tenant actors (owner runs this
    // spec), so .first() would now land on the teacher picker and time out on the missing 'WE' option.
    await dialog.getByRole('combobox', { name: /星期/ }).first().selectOption('WE')
    await dialog.locator('input[type="time"]').first().fill('07:00')
    await dialog
      .locator('label')
      .filter({ hasText: '容量' })
      .getByRole('spinbutton')
      .fill(String(CAPACITY))
    // 学期开始 is required (first date input); 学期结束 (second) left blank.
    await dialog.locator('input[type="date"]').first().fill(todayISODate())

    await dialog.getByRole('button', { name: '创建并生成课节' }).click()

    // The green status line confirms lessons materialized; horizon guarantees a non-zero count.
    await expect(dialog.getByText(/已生成 \d+ 节课/)).toBeVisible({ timeout: 15_000 })
  })

  test('管理学生：从「选择学生…」下拉选中已有学生 → 添加，花名册计数与姓名更新', async ({
    page,
    seed,
  }) => {
    await page.goto('/dashboard/courses')
    const card = courseCard(page)

    // Figma redesign 把「管理学生」收进了点班级名称才弹出的班级详情窗口：先经过「管理班级」列表
    // 窗口，点具体班级名称换成详情窗口，SectionRoster 以 embedded 形式直接展开，不用再点一次
    // 「管理学生」。详情窗口里还有「教师/助教」面板，也有一个同名「添加」按钮——按 DOM 顺序
    // （学生花名册在前）用 .first() 取花名册的那个。
    await card.getByRole('button', { name: '管理班级' }).click()
    await page.getByRole('dialog').getByRole('button', { name: sectionName }).click()
    const dialog = page.getByRole('dialog')

    // Pick seeded student A — active and not yet enrolled in this brand-new section, so it's offered.
    await dialog
      .getByRole('combobox', { name: '选择学生' })
      .selectOption({ label: seed.studentA.name })
    await dialog.getByRole('button', { name: '添加', exact: true }).first().click()

    // Roster count reflects the enrollment and the student's name shows in the in-读 list.
    await expect(dialog.getByText(`在读学生 1/${CAPACITY}`)).toBeVisible()
    await expect(dialog.getByText(seed.studentA.name)).toBeVisible()
  })

  test('归档与恢复课程：编辑 → 归档 → 卡片内恢复', async ({ page }) => {
    // archiveCourse/restoreCourse are plain Server Actions today (no window.confirm), but AUTHORING
    // lists archive under confirm-driven flows — register an accept handler defensively so this can't
    // hang if a confirm is ever added.
    page.on('dialog', (d) => d.accept())

    await page.goto('/dashboard/courses')
    const card = courseCard(page)

    // The course 编辑 lives in the card header (`div.mb-2`). Section-level editing now lives behind
    // 「管理班级」/the per-section dialog, so there's no other 编辑 button on the card to collide with —
    // the header scope is kept for robustness against future additions, not current ambiguity.
    await card.locator('div.mb-2').getByRole('button', { name: '编辑' }).click()
    await card.getByRole('button', { name: '归档' }).click()

    // Figma redesign（AdminConsole 的 courses 视图）把在读/已归档合并进同一张网格，用卡片头部的状态
    // Badge + 恢复按钮区分，不再是 tab 切换——课程卡始终是同一个 `section.p-4`，归档后不会消失，
    // 只是头部的 编辑 换成了 恢复。
    await expect(card.getByText('已归档', { exact: true })).toBeVisible()
    await card.locator('div.mb-2').getByRole('button', { name: '恢复', exact: true }).click()

    await expect(card.locator('div.mb-2').getByRole('button', { name: '编辑' })).toBeVisible()
    await expect(card.getByText('已归档', { exact: true })).toHaveCount(0)
  })
})
