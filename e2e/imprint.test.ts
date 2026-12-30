import { expect, test } from "@playwright/test";

import { env } from "#/e2e/env.ts";

test.describe("imprint", () => {
	for (const { pathname, title, heading } of [
		{ pathname: "/en/imprint", title: "Imprint", heading: "Legal disclosure" },
		{ pathname: "/de/imprint", title: "Impressum", heading: "Offenlegung" },
	]) {
		test(`${pathname} shows the imprint, and the footer links to it`, async ({ page }) => {
			await page.goto(pathname);

			const main = page.getByRole("main");
			await expect(main.getByRole("heading", { level: 1, name: title })).toBeVisible();
			/** The response of `e2e/imprint-server.ts`. */
			await expect(main.getByRole("heading", { level: 2, name: heading })).toBeVisible();
			await expect(main.getByText(`Service ${env.SERVICE_ID}`)).toBeVisible();

			await expect(page.getByRole("contentinfo").getByRole("link", { name: title })).toHaveAttribute("href", pathname);
		});
	}
});
