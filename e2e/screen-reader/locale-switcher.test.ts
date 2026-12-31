import { expect } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";
import { pressEnter, test } from "#/e2e/screen-reader/nvda.ts";

test.describe("locale switcher", () => {
	/** Switching replaces the root layout, so the focused link is replaced too. */
	test("announces the new page and the focused link", async ({ page, nvda }) => {
		await page.goto("/en/accessibility");
		await waitForHydration(page.getByRole("link", { name: "Deutsch (German)" }));
		await nvda.navigateToWebContent();

		await nvda.navigateNextLinkUntil(/Deutsch/, { maxNavigationAttempts: 20 });
		const spoken = await pressEnter(nvda);

		await expect(page.getByRole("link", { name: "Deutsch", exact: true })).toBeFocused();
		expect(spoken).toMatch(/Erklärung zur Barrierefreiheit/);
		expect(spoken).toMatch(/Deutsch, .*current page/);
	});
});
