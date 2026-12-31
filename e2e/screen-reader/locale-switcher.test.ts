import { expect } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";
import { listen, test } from "#/e2e/screen-reader/nvda.ts";

test.describe("locale switcher", () => {
	/** Switching replaces the root layout, so the focused link is replaced too. */
	test("announces the new page, and keeps focus on the switcher", async ({ page, nvda }) => {
		await page.goto("/en/accessibility");
		await waitForHydration(page.getByRole("link", { name: "Deutsch (German)" }));
		await nvda.navigateToWebContent();

		await nvda.navigateNextLinkUntil(/Deutsch/, { maxNavigationAttempts: 20 });
		const getSpoken = await listen(nvda, () => nvda.act());

		await expect(page.getByRole("heading", { level: 1, name: "Erklärung zur Barrierefreiheit" })).toBeVisible();
		await expect.poll(getSpoken, { timeout: 10_000 }).toMatch(/Erklärung zur Barrierefreiheit/);
		await expect(page.getByRole("link", { name: "Deutsch", exact: true })).toBeFocused();
		/** NVDA only says the title of the page by itself, so ask for the focus. */
		await nvda.perform(nvda.keyboardCommands.reportCurrentFocus);
		await expect.poll(getSpoken, { timeout: 10_000 }).toMatch(/^(?=.*deutsch)(?=.*link)(?=.*current page)/im);
	});
});
