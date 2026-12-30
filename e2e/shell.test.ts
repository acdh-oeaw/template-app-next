import { expect, test } from "@playwright/test";

import de from "#/content/de/metadata.json";

test.describe("app shell", () => {
	for (const pathname of ["/en", "/en/accessibility", "/en/does-not-exist", "/de", "/de/accessibility"]) {
		test(`${pathname} has a header and footer`, async ({ page }) => {
			await page.goto(pathname);

			await expect(page.getByRole("banner")).toBeVisible();
			await expect(page.getByRole("main")).toBeVisible();
			await expect(page.getByRole("contentinfo")).toBeVisible();
		});
	}

	test("footer stays at the bottom of short pages", async ({ page }) => {
		await page.goto("/en");

		const box = await page.getByRole("contentinfo").boundingBox();
		const viewport = page.viewportSize();

		expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(viewport?.height);
	});

	test("links navigate within the current locale", async ({ page }) => {
		await page.goto("/de");

		await page.getByRole("contentinfo").getByRole("link", { name: "Erklärung zur Barrierefreiheit" }).click();
		await expect(page).toHaveURL(/\/de\/accessibility$/);
		await expect(page.getByRole("heading", { level: 1, name: "Erklärung zur Barrierefreiheit" })).toBeVisible();

		await page.getByRole("banner").getByRole("link", { name: "ACDH-App" }).click();
		await expect(page).toHaveURL(/\/de$/);
		await expect(page.getByRole("banner").getByRole("link", { name: "ACDH-App" })).toBeVisible();
		/**
		 * Only fails sometimes without the fix, when the navigation starts before the page has hydrated.
		 *
		 * @see {@link https://github.com/facebook/react/pull/37814}
		 */
		await expect(page.getByRole("contentinfo")).toBeVisible();

		await page.getByRole("banner").getByRole("link", { name: "Über uns" }).click();
		await expect(page).toHaveURL(/\/de\/about$/);
		await expect(page.getByRole("heading", { level: 1, name: "Über uns" })).toBeVisible();
	});

	test("footer links to the social media profiles", async ({ page }) => {
		await page.goto("/de");

		const profiles: Array<{ name: string; social: Array<{ href: string }> }> = [
			{ name: de.title, social: de.social },
			de.publisher,
		];

		for (const { name, social } of profiles) {
			const list = page.getByRole("contentinfo").getByRole("list", { name: `Soziale Medien von ${name}`, exact: true });
			const links = list.getByRole("link");

			await expect(links).toHaveCount(social.length);

			for (const [index, { href }] of social.entries()) {
				await expect(links.nth(index)).toHaveAttribute("href", href);
				await expect(links.nth(index)).toHaveAccessibleName(/\S/);
			}
		}
	});
});
