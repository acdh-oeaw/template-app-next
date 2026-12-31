import { expect, type Page, test } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";

const pathname = "/en/e2e/server-action";

function getNameField(page: Page) {
	return page.getByRole("main").getByRole("textbox", { name: "Name", exact: true });
}

function getNicknameField(page: Page) {
	return page.getByRole("main").getByRole("textbox", { name: "Nickname", exact: true });
}

/** Password inputs have no aria role. */
function getPasswordField(page: Page) {
	return page.getByRole("main").getByLabel("Password", { exact: true });
}

async function gotoHydrated(page: Page, path: string): Promise<void> {
	await page.goto(path);
	await waitForHydration(page.getByRole("main").getByRole("button", { name: "Succeed", exact: true }));
}

async function submit(page: Page, button: string): Promise<void> {
	await page.getByRole("main").getByRole("button", { name: button, exact: true }).click();
}

test.describe("server actions", () => {
	test("show field errors for invalid input", async ({ page }) => {
		await gotoHydrated(page, pathname);
		await submit(page, "Succeed");

		const name = getNameField(page);
		await expect(name).toHaveAttribute("aria-invalid", "true");
		await expect(name).toHaveAccessibleDescription("Enter a name.");
		await expect(page.getByRole("main").getByRole("alert")).toHaveText("Please correct the highlighted fields.");
	});

	test("focus the first invalid field, and keep its error", async ({ page }) => {
		await gotoHydrated(page, pathname);
		await getNicknameField(page).fill("A nickname that is too long");
		await page.getByRole("main").getByRole("button", { name: "Succeed", exact: true }).focus();
		await page.keyboard.press("Enter");

		await expect(getNameField(page)).toBeFocused();
		await expect(getNameField(page)).toHaveAccessibleDescription("Enter a name.");
		await expect(getNicknameField(page)).toHaveAttribute("aria-invalid", "true");
	});

	test("don't move focus when it has left the submit button before the response", async ({ page }) => {
		const { promise: isFocusMoved, resolve: respond } = Promise.withResolvers<undefined>();
		await page.route(`**${pathname}`, async (route) => {
			if (route.request().method() === "POST") {
				await isFocusMoved;
			}

			await route.continue();
		});
		await gotoHydrated(page, pathname);
		await page.getByRole("main").getByRole("button", { name: "Succeed", exact: true }).focus();
		await page.keyboard.press("Enter");
		await getNicknameField(page).focus();
		respond(undefined);

		await expect(getNameField(page)).toHaveAttribute("aria-invalid", "true");
		await expect(getNicknameField(page)).toBeFocused();
	});

	test("translate the messages of checks without a message", async ({ page }) => {
		await gotoHydrated(page, "/de/e2e/server-action");
		await getNameField(page).fill("Ada");
		await getNicknameField(page).fill("A nickname that is too long");
		await submit(page, "Succeed");

		await expect(getNicknameField(page)).toHaveAccessibleDescription("Geben Sie einen gültigen Wert ein.");
	});

	test("check authorization before validation", async ({ baseURL, context, page }) => {
		await context.addCookies([{ name: "e2e-authorization", value: "denied", url: baseURL }]);
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");
		await submit(page, "Time out during validation");

		await expect(page.getByRole("main").getByRole("alert")).toHaveText("You are not allowed to do this.");
	});

	test("return data on success", async ({ page }) => {
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");
		await submit(page, "Succeed");

		await expect(page.getByRole("main").getByRole("status")).toHaveText("Saved Ada");
	});

	test("pass the values that the guard returns to the handler", async ({ baseURL, context, page }) => {
		await context.addCookies([{ name: "e2e-user", value: "Grace", url: baseURL }]);
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");
		await submit(page, "Succeed");

		await expect(page.getByRole("main").getByRole("status")).toHaveText("Saved Ada as Grace");
	});

	test("limit the requests of a client address", async ({ baseURL, context, page }) => {
		/** An address of its own, because tests run in parallel, from the same address. */
		const prefix = crypto.randomUUID().slice(0, 4);
		await context.setExtraHTTPHeaders({ "x-forwarded-for": `2001:db8:${prefix}::1` });
		await context.addCookies([{ name: "e2e-rate-limit", value: "on", url: baseURL }]);
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");

		await submit(page, "Succeed");
		await expect(page.getByRole("main").getByRole("status")).toHaveText("Saved Ada");

		/** Another address in the same /64 network counts as the same client. */
		await context.setExtraHTTPHeaders({ "x-forwarded-for": `2001:db8:${prefix}::2` });
		await getNameField(page).fill("Grace");
		await submit(page, "Succeed");
		await expect(page.getByRole("main").getByRole("status")).toHaveText("Saved Grace");

		await getNameField(page).fill("Ada");
		await submit(page, "Succeed");
		await expect(page.getByRole("main").getByRole("alert")).toHaveText("Too many attempts. Please try again later.");
	});

	test("show the message and field errors of an ActionError, and keep the values", async ({ page }) => {
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");
		await submit(page, "Fail expectedly");

		await expect(page.getByRole("main").getByRole("alert")).toHaveText("This name is taken.");
		await expect(getNameField(page)).toHaveAccessibleDescription("Choose another name.");
		await expect(getNameField(page)).toHaveValue("Ada");
	});

	test("don't send back the values of omitted fields", async ({ page }) => {
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");
		await getPasswordField(page).fill("secret");
		await submit(page, "Fail expectedly");

		await expect(page.getByRole("main").getByRole("alert")).toHaveText("This name is taken.");
		await expect(getNameField(page)).toHaveValue("Ada");
		await expect(getPasswordField(page)).toHaveValue("");
	});

	test("show a generic message for unexpected errors", async ({ page }) => {
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");
		await submit(page, "Fail unexpectedly");

		await expect(page.getByRole("main").getByRole("alert")).toHaveText(
			"An unexpected error occurred. Please try again.",
		);
		await expect(page.getByText("Internal error message")).toHaveCount(0);
	});

	test("show that a service is not available after a timeout", async ({ page }) => {
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");
		await submit(page, "Time out");

		await expect(page.getByRole("main").getByRole("alert")).toHaveText(
			"The service is not available. Please try again later.",
		);
	});

	test("show that a service is not available after a timeout during validation, and keep the values", async ({
		page,
	}) => {
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");
		await submit(page, "Time out during validation");

		await expect(page.getByRole("main").getByRole("alert")).toHaveText(
			"The service is not available. Please try again later.",
		);
		await expect(getNameField(page)).toHaveValue("Ada");
	});

	test("can redirect", async ({ page }) => {
		await gotoHydrated(page, pathname);
		await getNameField(page).fill("Ada");
		await submit(page, "Redirect");

		await expect(page).toHaveURL(/\/en$/);
	});

	test("translate messages with the locale of the page", async ({ page }) => {
		await gotoHydrated(page, "/de/e2e/server-action");
		await getNameField(page).fill("Ada");
		await submit(page, "Fail unexpectedly");

		await expect(page.getByRole("main").getByRole("alert")).toHaveText(
			"Ein unerwarteter Fehler ist aufgetreten. Bitte versuchen Sie es erneut.",
		);
	});

	test.describe("without javascript", () => {
		test.use({ javaScriptEnabled: false });

		test("show field errors and keep the values", async ({ page }) => {
			await page.goto(pathname);
			await getNameField(page).fill("Ada");
			await submit(page, "Fail expectedly");

			await expect(page.getByRole("main").getByRole("alert")).toHaveText("This name is taken.");
			await expect(getNameField(page)).toHaveValue("Ada");
		});
	});
});
