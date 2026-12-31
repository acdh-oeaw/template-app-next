import { expect } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";
import { pressEnter, test } from "#/e2e/screen-reader/nvda.ts";

test.describe("contact form", () => {
	test("announces errors from the server, and the invalid field", async ({ page, nvda }) => {
		await page.goto("/en/contact");
		const main = page.getByRole("main");
		const button = main.getByRole("button", { name: "Send" });
		await waitForHydration(button);
		await nvda.navigateToWebContent();

		/** Only spaces pass the browser's `required` check, but not the server's validation, which trims them. */
		await main.getByRole("textbox", { name: "Name" }).fill("   ");
		await main.getByRole("textbox", { name: "Email address" }).fill("ada@example.com");
		await main.getByRole("textbox", { name: "Message" }).fill("Hello!");
		await button.focus();
		const spoken = await pressEnter(nvda);

		await expect(main.getByRole("textbox", { name: "Name" })).toHaveAttribute("aria-invalid", "true");
		expect(spoken).toMatch(/please correct the highlighted fields/i);

		await main.getByRole("textbox", { name: "Name" }).focus();
		await nvda.perform(nvda.keyboardCommands.reportCurrentFocus, { capture: true });
		expect(await nvda.lastSpokenPhrase()).toMatch(/^(?=.*name)(?=.*invalid entry)(?=.*enter your name)/i);
	});
});
