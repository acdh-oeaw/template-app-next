import { expect } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";
import { pressEnter, test } from "#/e2e/screen-reader/nvda.ts";

test.describe("contact form", () => {
	test("announces errors from the server, also when they are the same again", async ({ page, nvda }) => {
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

		expect(await pressEnter(nvda)).toMatch(/please correct the highlighted fields\. enter your name\./i);
		expect(await pressEnter(nvda)).toMatch(/please correct the highlighted fields\. enter your name\./i);
	});
});
