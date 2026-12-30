import { expect, type Page, test } from "@playwright/test";

import { editor } from "#/e2e/github.ts";

async function signIn(page: Page): Promise<void> {
	await page.goto("/admin/login");
	await page
		.getByRole("link", { name: "GitHub" })
		.or(page.getByRole("button", { name: "GitHub" }))
		.click();

	await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
	await expect(page.getByText(editor.name)).toBeVisible();
}

/** Returns the url to edit the draft. */
async function createDraft(page: Page, title: string): Promise<string> {
	await page.goto("/admin/collections/news/new");
	await page.getByRole("textbox", { name: "Title" }).fill(title);
	await page.getByRole("spinbutton", { name: "day, Date" }).click();
	await page.keyboard.type("01122026");
	await page.getByRole("button", { name: "Save draft" }).click();
	await expect(page.getByRole("link", { name: "Preview" })).toBeVisible();

	return page.url();
}

/** Waits for the request, because the editor shows the new title before it is published. */
async function publish(page: Page): Promise<void> {
	const response = page.waitForResponse(
		(response) => response.request().method() !== "GET" && new URL(response.url()).pathname.startsWith("/api/cms/"),
	);
	await page.getByRole("button", { name: "Publish" }).click();

	expect((await response).ok()).toBe(true);
}

function getHeading(page: Page, name: string) {
	return page.getByRole("heading", { level: 1, name, exact: true });
}

test.describe("cms", () => {
	test("requires signing in for the admin ui and previews", async ({ page, request }) => {
		await page.goto("/admin/collections/news");

		await expect(page).toHaveURL(/\/admin\/login\?returnTo=%2Fadmin%2Fcollections%2Fnews$/);

		const response = await request.get("/en/news/welcome?preview", { maxRedirects: 0 });

		expect(response.headers().location).toContain("/admin/login");
	});

	test("shows changes on cached pages once they are published", async ({ page }, testInfo) => {
		/** The browsers share the content, and retries keep that of the failed run. */
		const title = `published-${testInfo.project.name}-${String(testInfo.retry)}`;
		const link = page.getByRole("main").getByRole("link", { name: title });

		await signIn(page);
		const entryUrl = await createDraft(page, title);

		await page.goto("/en/news");
		await expect(page.getByRole("main").getByRole("link", { name: "Welcome" })).toBeVisible();
		await expect(link).toHaveCount(0);

		await page.goto(entryUrl);
		await publish(page);

		await page.goto("/en/news");
		await link.click();
		await expect(getHeading(page, title)).toBeVisible();

		await page.goto(entryUrl);
		await page.getByRole("textbox", { name: "Title" }).fill(`${title} changed`);
		await publish(page);

		await page.goto(`/en/news/${title}`);
		await expect(getHeading(page, `${title} changed`)).toBeVisible();

		/** Only translated to English. */
		await page.goto("/de/news");
		await expect(page.getByRole("main").getByRole("link", { name: "Willkommen" })).toBeVisible();
		await expect(link).toHaveCount(0);
		await page.goto(`/en/news/${title}`);
		await page.getByRole("banner").getByRole("link", { name: "Deutsch (German)", exact: true }).click();
		await expect(page).toHaveURL(new RegExp(`/de/news/${title}$`));
		await expect(getHeading(page, "Seite nicht gefunden")).toBeVisible();
		await expect(page.getByText("nicht in diese Sprache übersetzt")).toBeVisible();

		await page.reload();
		await expect(page.getByText("nicht in diese Sprache übersetzt")).toBeVisible();

		await page.getByRole("main").getByRole("link", { name: "Alle Meldungen" }).click();
		await expect(page).toHaveURL(/\/de\/news$/);
	});

	test("shows drafts in previews only", async ({ browserName, page }, testInfo) => {
		// oxlint-disable-next-line playwright/no-skipped-test
		test.skip(browserName === "webkit", "WebKit does not send the `Secure` cookie of draft mode to http://localhost.");

		const title = `draft-${testInfo.project.name}-${String(testInfo.retry)}`;

		await signIn(page);
		await createDraft(page, title);

		await page.goto(`/en/news/${title}?preview`);
		await expect(getHeading(page, title)).toBeVisible();

		await page.getByRole("complementary", { name: "Preview" }).getByRole("link", { name: "Exit preview" }).click();
		await expect(page).toHaveURL(/\/en$/);
		await page.goto(`/en/news/${title}`);
		await expect(getHeading(page, "Page not found")).toBeVisible();
	});

	test("resizes uploaded images", async ({ page }) => {
		await signIn(page);
		await page.goto("/admin/media");

		const thumbnail = page.waitForResponse((response) => new URL(response.url()).pathname.startsWith("/media/"));
		const chooser = page.waitForEvent("filechooser");
		await page.getByRole("button", { name: "Choose files" }).click();
		await (await chooser).setFiles("app/apple-icon.png");

		const response = await thumbnail;
		expect(response.status()).toBe(200);
		expect(response.headers()["content-type"]).toBe("image/webp");
	});
});
