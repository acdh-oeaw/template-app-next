import { expect, type Page, test } from "@playwright/test";

import { matomoSiteId } from "#/e2e/analytics.ts";

interface PageView {
	url: unknown;
	title: unknown;
	referrer: unknown;
}

/** Commands stay in `window._paq`, because `e2e/matomo-server.ts` serves an empty `matomo.js`. */
function getCommands(page: Page): Promise<Array<Array<unknown>>> {
	return page.evaluate(() => (window._paq as Array<Array<unknown>> | undefined) ?? []);
}

async function getPageViews(page: Page): Promise<Array<PageView>> {
	const pageViews: Array<PageView> = [];
	let current: Partial<PageView> = {};

	for (const [name, value] of await getCommands(page)) {
		if (name === "setCustomUrl") {
			current.url = value;
		}
		if (name === "setDocumentTitle") {
			current.title = value;
		}
		if (name === "setReferrerUrl") {
			current.referrer = value;
		}
		if (name === "trackPageView") {
			pageViews.push({ url: current.url, title: current.title, referrer: current.referrer ?? null });
			current = {};
		}
	}

	return pageViews;
}

test.describe("analytics", () => {
	test("loads the tracker of the site without cookies", async ({ page }) => {
		const request = page.waitForRequest("**/matomo.js");
		await page.goto("/en");
		const script = new URL((await request).url());

		const commands = await getCommands(page);
		expect(commands).toContainEqual(["disableCookies"]);
		expect(commands).toContainEqual(["setTrackerUrl", new URL("./matomo.php", script).href]);
		expect(commands).toContainEqual(["setSiteId", matomoSiteId]);
	});

	test("tracks the first page view", async ({ page, baseURL }) => {
		await page.goto("/en?q=vienna#main-content");

		await expect
			.poll(() => getPageViews(page))
			.toStrictEqual([{ url: new URL("/en?q=vienna", baseURL).href, title: await page.title(), referrer: null }]);
	});

	test("tracks client navigations with the title of the new page", async ({ page, baseURL }) => {
		await page.goto("/en");
		await expect.poll(async () => (await getPageViews(page)).length).toBe(1);

		await page.getByRole("banner").getByRole("link", { name: "About" }).click();
		await expect(page).toHaveURL("/en/about");
		await expect(page).toHaveTitle(/About/);
		await expect.poll(async () => (await getPageViews(page)).length).toBe(2);

		const pageViews = await getPageViews(page);
		expect(pageViews[1]).toStrictEqual({
			url: new URL("/en/about", baseURL).href,
			title: await page.title(),
			referrer: new URL("/en", baseURL).href,
		});
	});

	test("waits for the title of a page that was not prefetched", async ({ page }) => {
		await page.route("**/*", async (route) => {
			const isPrefetch = "next-router-prefetch" in route.request().headers();
			await (isPrefetch ? route.abort() : route.continue());
		});
		await page.goto("/en");
		await expect.poll(async () => (await getPageViews(page)).length).toBe(1);

		await page.getByRole("banner").getByRole("link", { name: "About" }).click();
		await expect.poll(async () => (await getPageViews(page)).length).toBe(2);

		const pageViews = await getPageViews(page);
		expect(pageViews[1]!.title).toMatch(/^About/);
	});
});
