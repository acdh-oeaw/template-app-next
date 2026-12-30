import { expect, type Page, test } from "@playwright/test";

import { env } from "#/e2e/env.ts";
import { sitemapPages } from "#/e2e/pages.ts";

interface SitemapEntry {
	url: string;
	alternates: Record<string, string>;
}

/**
 * Parses with `DOMParser` rather than regexes, so invalid xml fails, and entities are decoded like in html attributes.
 *
 * @see {@link https://github.com/vercel/next.js/issues/77340}
 */
function parseSitemap(page: Page, xml: string) {
	return page.evaluate((xml) => {
		const sitemap = new DOMParser().parseFromString(xml, "application/xml");
		const error = sitemap.querySelector("parsererror")?.textContent ?? null;

		const entries = Array.from(sitemap.querySelectorAll("url"), (entry) => {
			const links = entry.querySelectorAll("link");

			return {
				url: entry.querySelector("loc")?.textContent ?? "",
				alternates: Object.fromEntries(
					Array.from(links, (link) => [link.getAttribute("hreflang") ?? "", link.getAttribute("href") ?? ""]),
				),
			};
		});

		return { error, entries };
	}, xml);
}

/** The proxy `matcher` must exclude `robots.txt` and `sitemap.xml`, so `maxRedirects: 0` also catches locale redirects. */
async function getSitemap(page: Page): Promise<Array<SitemapEntry>> {
	const response = await page.request.get("/sitemap.xml", { maxRedirects: 0 });
	expect(response.status()).toBe(200);

	const { error, entries } = await parseSitemap(page, await response.text());
	expect(error).toBeNull();

	return entries;
}

test.describe("robots.txt", () => {
	test("allows all crawlers", async ({ request }) => {
		const response = await request.get("/robots.txt", { maxRedirects: 0 });
		expect(response.status()).toBe(200);
		expect(response.headers()["content-type"]).toContain("text/plain");

		const robots = await response.text();
		expect(robots).toMatch(/^User-Agent: \*$/m);
		expect(robots).toMatch(/^Allow: \/$/m);
		expect(robots).not.toMatch(/^Disallow:/m);
	});

	if (env.SEARCH_ENGINE_INDEXING === "allowed") {
		test("links to the sitemap with an absolute url", async ({ baseURL, request }) => {
			const response = await request.get("/robots.txt", { maxRedirects: 0 });
			const sitemap = /^Sitemap: (.+)$/m.exec(await response.text())?.[1];

			expect(sitemap).toBe(new URL("/sitemap.xml", baseURL).href);
		});
	} else {
		test("does not link to the sitemap", async ({ request }) => {
			const response = await request.get("/robots.txt", { maxRedirects: 0 });

			expect(await response.text()).not.toMatch(/^Sitemap:/m);
		});
	}
});

test.describe("x-robots-tag", () => {
	test("is set on all responses unless indexing is allowed", async ({ page }) => {
		const asset = page.waitForResponse((response) => new URL(response.url()).pathname.startsWith("/_next/static/"));
		const responses: Array<{ url: () => string; headers: () => Record<string, string> } | null> = [
			await page.goto(sitemapPages[0] ?? "/"),
			await asset,
		];

		for (const pathname of ["/favicon.ico", "/robots.txt", "/sitemap.xml", "/does-not-exist"]) {
			responses.push(await page.request.get(pathname, { maxRedirects: 0 }));
		}

		for (const response of responses) {
			expect(response?.headers()["x-robots-tag"], response?.url()).toBe(
				env.SEARCH_ENGINE_INDEXING === "allowed" ? undefined : "noindex, nofollow",
			);
		}
	});
});

test.describe("sitemap.xml", () => {
	test("lists all pages in all locales", async ({ baseURL, page }) => {
		const response = await page.request.get("/sitemap.xml", { maxRedirects: 0 });
		expect(response.headers()["content-type"]).toContain("application/xml");

		const entries = await getSitemap(page);
		const listed = entries.map((entry) => entry.url);
		const expected = sitemapPages.map((pathname) => new URL(pathname, baseURL).href);

		expect(listed.toSorted()).toStrictEqual(expected.toSorted());
	});

	test("alternates are reciprocal", async ({ page }) => {
		const entries = await getSitemap(page);

		for (const entry of entries) {
			expect(Object.values(entry.alternates)).toContain(entry.url);

			for (const [hreflang, href] of Object.entries(entry.alternates)) {
				const alternate = entries.find((candidate) => candidate.url === href);

				expect(alternate, `${hreflang} alternate of ${entry.url}`).toBeDefined();
				expect(alternate?.alternates).toStrictEqual(entry.alternates);
			}
		}
	});

	for (const pathname of sitemapPages) {
		test(`${pathname} matches the page metadata`, async ({ page }) => {
			const entries = await getSitemap(page);
			const entry = entries.find((candidate) => new URL(candidate.url).pathname === pathname);

			const response = await page.goto(pathname);
			expect(response?.status()).toBe(200);
			expect(response?.request().redirectedFrom()).toBeNull();

			/**
			 * Compares the `href` properties, which normalize the urls, because Next.js renders the home page as the origin,
			 * without the trailing slash, which is the same url.
			 */
			const canonical = await page.locator('head link[rel="canonical"]').evaluate((link: HTMLLinkElement) => link.href);
			expect(canonical).toBe(entry?.url);
			await expect(page.locator('head meta[name="robots"]')).toHaveCount(0);

			const alternates = await page
				.locator('head link[rel="alternate"][hreflang]')
				.evaluateAll((links: Array<HTMLLinkElement>) => links.map((link) => [link.hreflang, link.href]));

			expect(Object.fromEntries(alternates)).toStrictEqual(entry?.alternates);
		});
	}
});
