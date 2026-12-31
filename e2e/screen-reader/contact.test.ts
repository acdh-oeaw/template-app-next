import { expect } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";
import { listen, test } from "#/e2e/screen-reader/nvda.ts";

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
		const getSpoken = await listen(nvda, () => page.keyboard.press("Enter"));

		await expect(main.getByRole("textbox", { name: "Name" })).toHaveAttribute("aria-invalid", "true");
		await expect.poll(getSpoken, { timeout: 10_000 }).toMatch(/please correct the highlighted fields/i);

		await main.getByRole("textbox", { name: "Name" }).focus();
		await nvda.perform(nvda.keyboardCommands.reportCurrentFocus);
		await expect.poll(getSpoken, { timeout: 10_000 }).toMatch(/^(?=.*name)(?=.*invalid entry)(?=.*enter your name)/im);
	});
});
