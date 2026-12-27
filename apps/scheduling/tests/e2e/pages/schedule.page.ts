import { expect, type Page, type Locator } from '@playwright/test'

// Page Object for /dashboard/schedule (src/app/dashboard/schedule/calendar.tsx). FullCalendar
// toolbar buttons have no stable role/text, so several locators here target class names by
// necessity — see tests/e2e/AUTHORING.md's FullCalendar gotcha.
export class SchedulePage {
  private readonly page: Page
  readonly heading: Locator
  private readonly calendarRoot: Locator
  readonly sectionSelect: Locator
  private readonly monthViewButton: Locator
  private readonly todayButton: Locator
  private readonly nextButton: Locator
  private readonly toolbarTitle: Locator
  private readonly drawer: Locator
  private readonly drawerHeading: Locator
  readonly loadingHint: Locator
  private readonly closeButton: Locator
  readonly attendanceRows: Locator
  readonly shareToggle: Locator
  readonly noteTextarea: Locator
  readonly locationInput: Locator
  readonly saveNoteButton: Locator
  readonly saveAllButton: Locator

  constructor(page: Page) {
    this.page = page
    this.heading = page.getByRole('heading', { name: '排课', exact: true })
    this.calendarRoot = page.locator('.fc').first()
    this.sectionSelect = page.getByTestId('section-select')
    this.monthViewButton = page.locator('.fc-dayGridMonth-button')
    this.todayButton = page.locator('.fc-today-button')
    this.nextButton = page.locator('.fc-next-button')
    this.toolbarTitle = page.locator('.fc-toolbar-title')
    this.drawer = page.getByTestId('lesson-detail-drawer')
    this.drawerHeading = page.getByRole('heading', { name: '课节详情' })
    this.loadingHint = page.getByText('加载中…')
    this.closeButton = page.getByRole('button', { name: '关闭' })
    this.attendanceRows = page.getByTestId('attendance-row')
    this.shareToggle = page.getByLabel('对外开放（学生 / 家长可见）')
    this.noteTextarea = page.getByPlaceholder('今天讲了…')
    this.locationInput = page.getByLabel('上课地点')
    this.saveNoteButton = page.getByRole('button', { name: '保存笔记', exact: true })
    this.saveAllButton = page.getByRole('button', { name: '一键保存所有更改', exact: true })
  }

  async goto() {
    await this.page.goto('/dashboard/schedule')
    await expect(this.calendarRoot).toBeVisible()
  }

  /** `calendar-event-<lessonId>` locator for a specific seeded lesson. */
  eventFor(lessonId: string): Locator {
    return this.page.getByTestId(`calendar-event-${lessonId}`)
  }

  /**
   * From the default (week) view, land on a known "current week" start, then page forward
   * (bounded) until `event` appears.
   *
   * FullCalendar DISABLES "今天" whenever the view already shows today, and the calendar loads on
   * the current week — so on a fresh load this button is disabled. Playwright's click waits for the
   * element to become actionable (enabled), so an unconditional click here hangs the full 15s and
   * times out (the observed CI failure). We only need it to guarantee a known "current week" start;
   * when it is already disabled we are on that week, so click only when it is actionable.
   *
   * Each page forward waits for the toolbar title text to actually change (= FullCalendar
   * navigation re-render has settled) before re-checking count — an un-retried count() read before
   * the re-render completes can read 0 and overshoot the target week (CI-only flaky).
   */
  async revealEventByPaging(event: Locator) {
    if (await this.todayButton.isEnabled()) await this.todayButton.click()

    for (let i = 0; i < 8 && (await event.count()) === 0; i++) {
      const before = (await this.toolbarTitle.textContent()) ?? ''
      await this.nextButton.click()
      await expect(this.toolbarTitle).not.toHaveText(before)
    }
  }

  /**
   * Navigate to the schedule, switch to month view, then open one lesson's detail drawer. The seed
   * guarantees section A has lessons around now, and the calendar's initialDate is the first event's
   * start, so month view always contains at least one event.
   *
   * `which` picks WHICH event — and that choice is load-bearing, not cosmetic. Every drawer test
   * shares one database (workers:1, serial), so two tests that both open 'first' see each other's
   * writes. A test whose premise is "this lesson has no shared-note row yet" must therefore open a
   * lesson no other test writes to; pass 'last' for that.
   */
  async openLessonDrawer(which: 'first' | 'last' = 'first'): Promise<Locator> {
    await this.goto()
    await this.monthViewButton.click()

    const events = this.page.locator('[data-testid^="calendar-event-"]')
    const target = which === 'last' ? events.last() : events.first()
    await expect(target).toBeVisible()
    await target.click()

    await expect(this.drawer).toBeVisible()
    await expect(this.drawerHeading).toBeVisible()
    return this.drawer
  }

  async closeDrawer() {
    await this.closeButton.click()
    await expect(this.drawer).toHaveCount(0)
  }
}
