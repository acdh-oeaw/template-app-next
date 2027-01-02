import { readFile } from "node:fs/promises";
import { join } from "node:path";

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

/** Parses with `DOMParser`, so that invalid xml fails. */
async function getFeedItems(page: Page, pathname: string): Promise<Array<{ title: string; link: string }>> {
	const response = await page.request.get(pathname, { maxRedirects: 0 });
	expect(response.status()).toBe(200);
	expect(response.headers()["content-type"]).toContain("application/rss+xml");

	return page.evaluate(
		(xml) => {
			const feed = new DOMParser().parseFromString(xml, "application/xml");
			const error = feed.querySelector("parsererror");

			if (error != null) {
				throw new Error(error.textContent);
			}

			return Array.from(feed.querySelectorAll("item"), (item) => {
				return {
					title: item.querySelector("title")?.textContent ?? "",
					link: item.querySelector("link")?.textContent ?? "",
				};
			});
		},
		await response.text(),
	);
}

/** Each upload needs different bytes, because the cms offers to use a file that it has already instead. */
async function createImage(name: string): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
	const image = await readFile(join(import.meta.dirname, "../app/apple-icon.png"));

	/** Decoders ignore data after the end of the image. */
	return { name: `${name}.png`, mimeType: "image/png", buffer: Buffer.concat([image, Buffer.from(name)]) };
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

		/** Text with links reads other content, which fails in previews when it is in a cached component. */
		await page.goto("/en/news/editing-content");
		await expect(page.getByRole("main").getByRole("link", { name: "Welcome" })).toBeVisible();

		await page.getByRole("complementary", { name: "Preview" }).getByRole("link", { name: "Exit preview" }).click();
		await expect(page).toHaveURL(/\/en$/);
		await page.goto(`/en/news/${title}`);
		await expect(getHeading(page, "Page not found")).toBeVisible();
	});

	test("links to other content in the language of the page", async ({ page }) => {
		await page.goto("/de/news/editing-content");
		await page.getByRole("main").getByRole("link", { name: "Willkommen" }).click();

		await expect(page).toHaveURL(/\/de\/news\/welcome$/);
		await expect(getHeading(page, "Willkommen")).toBeVisible();
	});

	test("links to an rss feed in the language of the page", async ({ baseURL, page }) => {
		await page.goto("/de/news");

		const pathname = "/de/news/feed.xml";
		await expect(page.getByRole("main").getByRole("link", { name: "RSS-Feed" })).toHaveAttribute("href", pathname);
		await expect(page.locator('head link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute(
			"href",
			new URL(pathname, baseURL).href,
		);

		expect(await getFeedItems(page, pathname)).toContainEqual({
			title: "Willkommen",
			link: new URL("/de/news/welcome", baseURL).href,
		});
	});

	test("adds published content to the rss feed", async ({ page }, testInfo) => {
		const title = `feed-${testInfo.project.name}-${String(testInfo.retry)}`;

		async function getTitles(pathname: string): Promise<Array<string>> {
			return (await getFeedItems(page, pathname)).map((item) => item.title);
		}

		await signIn(page);
		await createDraft(page, title);
		expect(await getTitles("/en/news/feed.xml")).not.toContain(title);

		await publish(page);
		expect(await getTitles("/en/news/feed.xml")).toContain(title);
		/** Only translated to English. */
		expect(await getTitles("/de/news/feed.xml")).not.toContain(title);
	});

	test("finds content in the language of the page", async ({ page }) => {
		const main = page.getByRole("main");

		await page.goto("/de/search?q=Meldung");
		await main.getByRole("link", { name: "Willkommen" }).click();
		await expect(page).toHaveURL(/\/de\/news\/welcome$/);

		await page.goto("/en/search?q=Meldung");
		await expect(main.getByText("No results", { exact: true })).toBeVisible();
	});

	test("shows images in the text, in the editor and on the page", async ({ page }, testInfo) => {
		const title = `image-${testInfo.project.name}-${String(testInfo.retry)}`;

		await signIn(page);
		await createDraft(page, title);

		const sections = page.getByRole("group", { name: "Sections" });
		await sections.getByRole("button", { name: "Add section" }).click();
		await page.getByRole("menuitem", { name: "Text" }).click();
		await sections.getByRole("textbox", { name: "Content" }).click();
		await sections
			.getByRole("toolbar", { name: "Content formatting" })
			.getByRole("button", { name: "Insert", exact: true })
			.click();
		await page.getByRole("menuitem", { name: "Image" }).click();
		await sections.getByRole("button", { name: "Choose" }).click();

		const chooser = page.waitForEvent("filechooser");
		await page.getByRole("dialog").getByRole("button", { name: "Choose a file" }).click();
		await (await chooser).setFiles(await createImage(title));

		const content = sections.getByRole("textbox", { name: "Content" });
		/** Without an alternative text, images are decorative. The preview replaces the form when it is closed. */
		await content.getByRole("button", { name: "Image", exact: true }).click();
		await expect(content.getByRole("button", { name: "Choose" })).toBeHidden();
		await expect(content.getByRole("presentation")).toBeVisible();
		await publish(page);

		await page.goto(`/en/news/${title}`);
		await expect(page.getByRole("figure").getByRole("presentation")).toBeVisible();
	});

	test("resizes uploaded images", async ({ page }, testInfo) => {
		await signIn(page);
		await page.goto("/admin/media");

		const thumbnail = page.waitForResponse((response) => new URL(response.url()).pathname.startsWith("/media/"));
		const chooser = page.waitForEvent("filechooser");
		await page.getByRole("button", { name: "Choose files" }).click();
		await (await chooser).setFiles(await createImage(`upload-${testInfo.project.name}-${String(testInfo.retry)}`));

		const response = await thumbnail;
		expect(response.status()).toBe(200);
		expect(response.headers()["content-type"]).toBe("image/webp");
	});
});
