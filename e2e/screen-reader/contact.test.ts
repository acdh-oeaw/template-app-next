import { expect } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";
import { pressEnter, test } from "#/e2e/screen-reader/nvda.ts";

test.describe("contact form", () => {
	test("announces errors from the server", async ({ page, nvda }) => {
		await page.goto("/en/contact");
		const main = page.getByRole("main");
		await waitForHydration(main.getByRole("button", { name: "Send" }));
		await nvda.navigateToWebContent();

		/** Only spaces pass the browser's `required` check, but not the server's validation, which trims them. */
		await main.getByRole("textbox", { name: "Name" }).fill("   ");
		await main.getByRole("textbox", { name: "Email address" }).fill("ada@example.com");
		await main.getByRole("textbox", { name: "Message" }).fill("Hello!");
		/** Submits the form too, but focus is not on the button. */
		await main.getByRole("textbox", { name: "Email address" }).focus();

		expect(await pressEnter(nvda)).toMatch(/please correct the highlighted fields\. enter your name\.$/i);

		/** The browser does not submit the form again while the field has an error, so React Aria focuses the field. */
		expect(await pressEnter(nvda)).toMatch(/name, .*invalid entry.*enter your name/i);
		await expect(main.getByRole("textbox", { name: "Name" })).toBeFocused();

		/** Changing the field clears its error, so the form is submitted, and the server returns the same error again. */
		await main.getByRole("textbox", { name: "Name" }).fill("  ");
		await main.getByRole("textbox", { name: "Email address" }).focus();
		expect(await pressEnter(nvda)).toMatch(/please correct the highlighted fields\. enter your name\./i);
	});
});
