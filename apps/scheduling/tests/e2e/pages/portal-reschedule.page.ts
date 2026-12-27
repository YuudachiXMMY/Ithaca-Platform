import type { Page, Locator } from '@playwright/test'

// Page Object for /portal/reschedule (家长改期申请).
export class PortalReschedulePage {
  private readonly page: Page
  readonly heading: Locator
  readonly emptyNote: Locator
  readonly formHeading: Locator
  readonly lessonSelect: Locator
  readonly startInput: Locator
  readonly endInput: Locator
  private readonly reasonInput: Locator
  private readonly submitButton: Locator
  private readonly rows: Locator

  constructor(page: Page) {
    this.page = page
    this.heading = page.getByRole('heading', { name: '改期申请', exact: true })
    this.emptyNote = page.getByText('近期暂无可申请改期的课节。')
    this.formHeading = page.getByRole('heading', { name: '申请改期', exact: true })
    this.lessonSelect = page.getByTestId('reschedule-lesson-select')
    this.startInput = page.getByTestId('reschedule-start-input')
    this.endInput = page.getByTestId('reschedule-end-input')
    this.reasonInput = page.getByTestId('reschedule-reason')
    this.submitButton = page.getByTestId('reschedule-submit')
    this.rows = page.getByTestId('reschedule-row')
  }

  async goto() {
    await this.page.goto('/portal/reschedule')
  }

  async submit(reason: string) {
    await this.reasonInput.fill(reason)
    await this.submitButton.click()
  }

  /** The 我的申请 row tagged with `reason` — never match by position (shared DB, serial run). */
  rowFor(reason: string): Locator {
    return this.rows.filter({ hasText: reason })
  }

  async cancel(row: Locator) {
    await row.getByTestId('reschedule-cancel').click()
  }
}
