import { expect, test } from "@playwright/test";

test.describe("imprint", () => {
	for (const { pathname, title } of [
		{ pathname: "/en/imprint", title: "Imprint" },
		{ pathname: "/de/imprint", title: "Impressum" },
	]) {
		test(`${pathname} shows the imprint, and the footer links to it`, async ({ page }) => {
			await page.goto(pathname);

			const main = page.getByRole("main");
			await expect(main.getByRole("heading", { level: 1, name: title })).toBeVisible();
			/** The text that the app renders in end-to-end tests, instead of requesting the imprint service. */
			await expect(main.getByRole("heading", { level: 2, name: "Legal disclosure" })).toBeVisible();

			await expect(page.getByRole("contentinfo").getByRole("link", { name: title })).toHaveAttribute("href", pathname);
		});
	}
});
