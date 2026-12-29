import { expect, type Page, test } from "@playwright/test";

import de from "#/content/de/metadata.json";
import en from "#/content/en/metadata.json";
import { googleSiteVerification } from "#/e2e/site-verification.ts";

const locales = [
	{ prefix: "/en", lang: "en-GB", og: "en_GB", alternate: "de_AT", meta: en, accessibility: "Accessibility statement" },
	{
		prefix: "/de",
		lang: "de-AT",
		og: "de_AT",
		alternate: "en_GB",
		meta: de,
		accessibility: "Erklärung zur Barrierefreiheit",
	},
];

function getMeta(page: Page, key: string) {
	return page.locator(`head meta[name="${key}"], head meta[property="${key}"]`);
}

for (const { prefix, lang, og, alternate, meta, accessibility } of locales) {
	test.describe(`metadata for ${lang}`, () => {
		test("index page uses the site title", async ({ page }) => {
			await page.goto(prefix);

			await expect(page).toHaveTitle(meta.title);
			await expect(getMeta(page, "og:title")).toHaveAttribute("content", meta.title);
		});

		test("accessibility page uses the title template", async ({ page }) => {
			await page.goto(`${prefix}/accessibility`);

			await expect(page).toHaveTitle(`${accessibility} | ${meta.title}`);
			await expect(getMeta(page, "og:title")).toHaveAttribute("content", accessibility);
		});

		for (const pathname of [prefix, `${prefix}/accessibility`]) {
			test(`${pathname} is localized`, async ({ baseURL, page }) => {
				await page.goto(pathname);

				await expect(page.locator("html")).toHaveAttribute("lang", lang);
				await expect(getMeta(page, "description")).toHaveAttribute("content", meta.description);
				await expect(getMeta(page, "og:description")).toHaveAttribute("content", meta.description);
				await expect(getMeta(page, "og:site_name")).toHaveAttribute("content", meta.title);
				await expect(getMeta(page, "og:locale")).toHaveAttribute("content", og);
				await expect(getMeta(page, "og:locale:alternate")).toHaveAttribute("content", alternate);

				const url = new URL(pathname, baseURL).href;
				await expect(getMeta(page, "og:url")).toHaveAttribute("content", url);
				await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute("href", url);
			});
		}

		test("links a localized OpenGraph image", async ({ baseURL, page, request }) => {
			/** The accessibility page sets its own `openGraph`, which replaces that of the layout. */
			for (const pathname of [prefix, `${prefix}/accessibility`]) {
				await page.goto(pathname);

				const url = await getMeta(page, "og:image").getAttribute("content");
				const { origin, pathname: imagePathname } = new URL(url ?? "");
				expect(origin + imagePathname).toBe(new URL(`${prefix}/og-image`, baseURL).href);
				await expect(getMeta(page, "og:image:alt")).toHaveAttribute("content", meta.title);
				await expect(getMeta(page, "og:image:width")).toHaveAttribute("content", "1200");
				await expect(getMeta(page, "og:image:height")).toHaveAttribute("content", "630");
				await expect(getMeta(page, "twitter:card")).toHaveAttribute("content", "summary_large_image");
			}

			const response = await request.get(`${prefix}/og-image`);
			expect(response.status()).toBe(200);
			expect(response.headers()["content-type"]).toBe("image/png");
		});

		test("describes the website with JSON-LD", async ({ baseURL, page }) => {
			await page.goto(`${prefix}/accessibility`);

			const script = page.locator('script[type="application/ld+json"]');
			await expect(script).toHaveCount(1);

			const social: Array<{ href: string }> = meta.social;
			const data = JSON.parse((await script.textContent()) ?? "") as Record<string, unknown>;
			expect(data).toMatchObject({
				"@context": "https://schema.org",
				"@type": "WebSite",
				name: meta.title,
				description: meta.description,
				inLanguage: lang,
				sameAs: social.map((link) => link.href),
				publisher: {
					"@type": "Organization",
					name: meta.publisher.name,
					sameAs: meta.publisher.social.map((link) => link.href),
				},
			});
			expect(data.url).toBe(new URL(prefix, baseURL).href);
		});
	});
}

test.describe("site verification", () => {
	test("the root url leads to the token for Google Search Console", async ({ page }) => {
		await page.goto("/");

		await expect(getMeta(page, "google-site-verification")).toHaveAttribute("content", googleSiteVerification);
	});
});

test.describe("manifest", () => {
	test("uses the default locale", async ({ request }) => {
		const response = await request.get("/manifest.webmanifest");
		expect(response.status()).toBe(200);

		expect(await response.json()).toMatchObject({
			name: en.manifest.name,
			short_name: en.manifest.shortName,
			description: en.description,
			start_url: "/en",
		});
	});

	test("lists icons that exist, including a maskable one", async ({ request }) => {
		const response = await request.get("/manifest.webmanifest");
		const { icons } = (await response.json()) as { icons: Array<{ src: string; type: string; purpose?: string }> };

		expect(icons.map((icon) => icon.purpose)).toContain("maskable");

		for (const { src, type } of icons) {
			const icon = await request.get(src, { maxRedirects: 0 });
			expect(icon.status(), src).toBe(200);
			expect(icon.headers()["content-type"], src).toBe(type);
		}
	});
});
