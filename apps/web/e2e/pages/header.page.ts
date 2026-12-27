import type { Locator, Page } from '@playwright/test';

/**
 * The site header's responsive chrome: the mobile hamburger/drawer and the desktop scroll-state
 * transition. Both `smoke.spec.ts` and `admissions-funnel.spec.ts` drove the drawer-opening
 * sequence independently before this existed — this is the one place it lives now.
 */
export class HeaderHarness {
	private readonly page: Page;
	private readonly hamburger: Locator;

	constructor(page: Page) {
		this.page = page;
		this.hamburger = page.locator('header button[aria-expanded]').first();
	}

	/**
	 * Opens the mobile drawer and returns its `<nav>`. There are now THREE `<nav>` elements in the
	 * header (desktop left group, desktop right group, mobile drawer); `.last()` is what picks the
	 * drawer out of the three, and only holds once it is actually open.
	 */
	async openDrawer(): Promise<Locator> {
		await this.hamburger.click();
		return this.page
			.getByRole('navigation')
			.filter({ has: this.page.locator('ul') })
			.last();
	}

	/** The desktop Programs dropdown trigger — scoped by href, see smoke.spec.ts for why. */
	programsTrigger(): Locator {
		return this.page.locator('header a[aria-haspopup="true"][href="/programs"]');
	}

	/**
	 * The header's scroll-driven visual state. Evaluated in-page because none of it is exposed as
	 * an attribute: `painted`/`blurred` are the bar's own background, `scrim` is the dark overlay's
	 * opacity, and `inkLogo` is which wordmark variant is currently on screen.
	 */
	async state() {
		return this.page.evaluate(() => {
			const header = document.querySelector('header')!;
			const scrim = header.children[0] as HTMLElement;
			return {
				painted: getComputedStyle(header).backgroundColor !== 'rgba(0, 0, 0, 0)',
				blurred: getComputedStyle(header).backdropFilter.includes('blur'),
				scrim: Number(getComputedStyle(scrim).opacity),
				inkLogo: (header.querySelector('img') as HTMLImageElement).currentSrc.includes('logo-ink')
			};
		});
	}
}
