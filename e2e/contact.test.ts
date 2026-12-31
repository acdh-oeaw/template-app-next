import { expect, type Page, test } from "@playwright/test";

import { env } from "#/e2e/env.ts";
import { waitForHydration } from "#/e2e/hydration.ts";
import { assertMailpitIsRunning, getMessage } from "#/e2e/mailpit.ts";

const pathname = "/en/contact";

async function gotoHydrated(page: Page): Promise<void> {
	await page.goto(pathname);
	await waitForHydration(page.getByRole("main").getByRole("button", { name: "Send" }));
}

async function fillForm(page: Page, values: { name: string; email: string; message: string }): Promise<void> {
	const main = page.getByRole("main");
	await main.getByRole("textbox", { name: "Name" }).fill(values.name);
	await main.getByRole("textbox", { name: "Email address" }).fill(values.email);
	await main.getByRole("textbox", { name: "Message" }).fill(values.message);
}

test.describe("contact form", () => {
	test.beforeEach(async ({ context }) => {
		/** An address of its own, because the action is rate limited, and tests run in parallel from the same address. */
		const prefix = crypto.randomUUID().slice(0, 4);
		await context.setExtraHTTPHeaders({ "x-forwarded-for": `2001:db8:${prefix}::1` });
	});

	test("shows field errors from the server", async ({ page }) => {
		await gotoHydrated(page);
		/** Only spaces pass the browser's `required` check, but not the server's validation, which trims them. */
		await fillForm(page, { name: "   ", email: "ada@example.com", message: "Hello!" });
		await page.getByRole("main").getByRole("button", { name: "Send" }).click();

		const name = page.getByRole("main").getByRole("textbox", { name: "Name" });
		await expect(name).toHaveAttribute("aria-invalid", "true");
		await expect(name).toHaveAccessibleDescription("Enter your name.");
		await expect(page.getByRole("main").getByRole("textbox", { name: "Message" })).toHaveValue("Hello!");
	});

	test("clears an error from the server with the first change", async ({ page }) => {
		await gotoHydrated(page);
		await fillForm(page, { name: "   ", email: "ada@example.com", message: "Hello!" });
		await page.getByRole("main").getByRole("button", { name: "Send" }).click();

		const name = page.getByRole("main").getByRole("textbox", { name: "Name" });
		await expect(name).toHaveAttribute("aria-invalid", "true");

		await name.focus();
		await page.keyboard.type("A");
		await expect(name).not.toHaveAttribute("aria-invalid", "true");
		await expect(name).toBeFocused();
	});

	test("focuses the field when submitting an unchanged error from the server again", async ({ page }) => {
		await gotoHydrated(page);
		await fillForm(page, { name: "   ", email: "ada@example.com", message: "Hello!" });
		const main = page.getByRole("main");
		await main.getByRole("button", { name: "Send" }).click();
		await expect(main.getByRole("textbox", { name: "Name" })).toHaveAttribute("aria-invalid", "true");

		const requests: Array<string> = [];
		page.on("request", (request) => {
			if (request.method() === "POST") {
				requests.push(request.url());
			}
		});
		await main.getByRole("button", { name: "Send" }).click();

		await expect(main.getByRole("textbox", { name: "Name" })).toBeFocused();
		await expect(main.getByRole("textbox", { name: "Name" })).toHaveAccessibleDescription("Enter your name.");
		expect(requests).toStrictEqual([]);
	});

	test("clears the error of a field once it is corrected, without changing the message before", async ({ page }) => {
		await gotoHydrated(page);
		const main = page.getByRole("main");
		await main.getByRole("button", { name: "Send" }).click();

		const email = main.getByRole("textbox", { name: "Email address" });
		await expect(email).toHaveAttribute("aria-invalid", "true");
		const message = await email.evaluate((input: HTMLInputElement) => input.validationMessage);
		await expect(email).toHaveAccessibleDescription(message);

		await email.focus();
		await page.keyboard.type("ada");
		await expect(email).toHaveAttribute("aria-invalid", "true");
		/** Screen readers read a message that changes after each character, even though the browser has another one. */
		await expect(email).toHaveAccessibleDescription(message);
		await expect(email).not.toHaveJSProperty("validationMessage", message);

		await page.keyboard.type("@example");
		await expect(email).not.toHaveAttribute("aria-invalid", "true");

		/** Not valid until the next character, but this is not an error yet. */
		await page.keyboard.type(".");
		await expect(email).not.toHaveJSProperty("validationMessage", "");
		await expect(email).not.toHaveAttribute("aria-invalid", "true");

		await page.keyboard.type("com");
		await expect(email).not.toHaveAttribute("aria-invalid", "true");
		await expect(email).toBeFocused();
	});

	/** When errors only clear on blur, pressing the button moves it away from the pointer, and the click is lost. */
	test("sends with the first click after correcting errors", async ({ page }) => {
		await gotoHydrated(page);
		const main = page.getByRole("main");
		await main.getByRole("button", { name: "Send" }).click();
		await expect(main.getByRole("textbox", { name: "Message" })).toHaveAttribute("aria-invalid", "true");

		await fillForm(page, { name: "   ", email: "ada@example.com", message: "Hello!" });
		await main.getByRole("button", { name: "Send" }).click();

		/** From the server, so the form was sent. */
		await expect(main.getByRole("alert")).toHaveText("Please correct the highlighted fields. Enter your name.");
	});

	test.describe("with Mailpit as smtp server", () => {
		test.beforeAll(async ({ request }) => {
			await assertMailpitIsRunning(request);
		});

		test("sends the message to the recipient, with the sender as reply-to address", async ({ page, request }) => {
			const token = crypto.randomUUID();
			const values = { name: `Ada ${token}`, email: "ada@example.com", message: `Hello!\n\nFrom ${token}` };

			await gotoHydrated(page);
			await fillForm(page, values);
			await page.getByRole("main").getByRole("button", { name: "Send" }).click();

			await expect(page.getByRole("main").getByRole("status")).toHaveText("Thank you, your message has been sent.");

			const mail = await getMessage(request, token);
			expect(mail.To.map((to) => to.Address)).toStrictEqual([env.CONTACT_FORM_RECIPIENT]);
			expect(mail.ReplyTo).toStrictEqual([{ Name: values.name, Address: values.email }]);
			/** Mail has CRLF line breaks. */
			expect(mail.Text.replaceAll("\r\n", "\n")).toContain(values.message);
		});
	});

	/** Without sending mail, so this needs no smtp server. */
	test("responds to bots that fill in the honeypot as if the message was sent", async ({ page }) => {
		await gotoHydrated(page);
		await fillForm(page, { name: "Bot", email: "bot@example.com", message: "Spam" });
		/** People cannot fill in the hidden field, which Playwright refuses too, so set its value directly. */
		await page
			.getByRole("main")
			.getByRole("textbox", { name: "Website", includeHidden: true })
			.evaluate((input: HTMLInputElement) => {
				input.value = "https://example.com";
			});
		await page.getByRole("main").getByRole("button", { name: "Send" }).click();

		await expect(page.getByRole("main").getByRole("status")).toHaveText("Thank you, your message has been sent.");
	});
});
