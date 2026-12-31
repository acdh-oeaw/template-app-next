import { expect } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";
import { listen, test } from "#/e2e/screen-reader/nvda.ts";

test.describe("navigation", () => {
	test("announces landmarks", async ({ page, nvda }) => {
		await page.goto("/en");
		await nvda.navigateToWebContent();

		const getSpoken = await listen(nvda, () =>
			nvda.navigateNextLandmarkUntil(/content ?info/i, { maxNavigationAttempts: 10 }),
		);
		const spoken = await getSpoken();

		expect(spoken).toMatch(/\bmain, navigation landmark/i);
		expect(spoken).toMatch(/\blanguage, navigation landmark/i);
		expect(spoken).toMatch(/\bmain landmark/i);
	});

	test("moves to the main content with the skip link", async ({ page, nvda }) => {
		await page.goto("/en");
		await nvda.navigateToWebContent();

		/** The first element of the page, where NVDA starts to read. */
		expect(await nvda.lastSpokenPhrase()).toMatch(/skip to main content/i);

		const getSpoken = await listen(nvda, () => nvda.act());

		await expect(page.getByRole("main")).toBeFocused();
		await expect.poll(getSpoken, { timeout: 10_000 }).toMatch(/main landmark/i);
	});

	test("announces the new page after a client navigation", async ({ page, nvda }) => {
		await page.goto("/en");
		await waitForHydration(page.getByRole("contentinfo").getByRole("link", { name: "Accessibility statement" }));
		await nvda.navigateToWebContent();

		await nvda.navigateNextLinkUntil(/accessibility statement/i, { maxNavigationAttempts: 30 });
		const getSpoken = await listen(nvda, () => nvda.act());

		await expect(page.getByRole("heading", { level: 1, name: "Accessibility statement" })).toBeVisible();
		await expect.poll(getSpoken, { timeout: 10_000 }).toMatch(/^accessibility statement$/im);
	});
});
