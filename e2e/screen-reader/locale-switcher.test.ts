import { type NVDAPlaywright, nvdaTest as test } from "@guidepup/playwright";
import { expect } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";

/** Everything that NVDA has said since `start`, which is a length of its log. */
async function getSpoken(nvda: NVDAPlaywright, start: number): Promise<string> {
	return (await nvda.spokenPhraseLog()).slice(start).join("\n");
}

test.describe("locale switcher", () => {
	test.afterEach(async ({ nvda }, testInfo) => {
		await testInfo.attach("spoken-phrases.txt", {
			body: (await nvda.spokenPhraseLog()).join("\n"),
			contentType: "text/plain",
		});
	});

	/** Switching replaces the root layout, so the focused link is replaced too. */
	test("announces the new page, and keeps focus on the switcher", async ({ page, nvda }) => {
		await page.goto("/en/accessibility");
		await waitForHydration(page.getByRole("link", { name: "Deutsch (German)" }));
		await nvda.navigateToWebContent();

		await nvda.navigateNextLinkUntil(/Deutsch/, { maxNavigationAttempts: 20 });
		const start = (await nvda.spokenPhraseLog()).length;
		await nvda.act();

		await expect(page.getByRole("heading", { level: 1, name: "Erklärung zur Barrierefreiheit" })).toBeVisible();
		await expect.poll(() => getSpoken(nvda, start), { timeout: 10_000 }).toMatch(/Erklärung zur Barrierefreiheit/);
		await expect(page.getByRole("link", { name: "Deutsch", exact: true })).toBeFocused();
		/** NVDA only says the title of the page by itself, so ask for the focus. */
		await nvda.perform(nvda.keyboardCommands.reportCurrentFocus);
		await expect
			.poll(() => getSpoken(nvda, start), { timeout: 10_000 })
			.toMatch(/^(?=.*deutsch)(?=.*link)(?=.*current page)/im);
	});
});
