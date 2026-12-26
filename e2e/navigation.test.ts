import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";

function getNavigation(page: Page, name: string): Locator {
	return page.getByRole("banner").getByRole("navigation", { name });
}

async function getMenuButton(page: Page): Promise<Locator> {
	const button = getNavigation(page, "Main").getByRole("button", { name: "Menu" });
	await waitForHydration(button);

	return button;
}

test.describe("main navigation", () => {
	test("is a labelled navigation landmark", async ({ page }) => {
		await page.goto("/en");

		await expect(getNavigation(page, "Main")).toBeVisible();
		await expect(getNavigation(page, "Main").getByRole("link")).toHaveText(["Home", "About", "Contact", "Search"]);
	});

	test("is localized", async ({ page }) => {
		await page.goto("/de");

		await expect(getNavigation(page, "Hauptnavigation")).toBeVisible();
		await expect(getNavigation(page, "Hauptnavigation").getByRole("link")).toHaveText([
			"Startseite",
			"Über uns",
			"Kontakt",
			"Suche",
		]);
		await expect(getNavigation(page, "Hauptnavigation").getByRole("link", { name: "Über uns" })).toHaveAttribute(
			"href",
			"/de/about",
		);
	});

	test("marks the link to the current page", async ({ page }) => {
		await page.goto("/en/about");

		const navigation = getNavigation(page, "Main");

		await expect(navigation.getByRole("link", { name: "About" })).toHaveAttribute("aria-current", "page");
		await expect(navigation.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
	});

	test("marks no link on pages outside the navigation", async ({ page }) => {
		await page.goto("/en/accessibility");

		const navigation = getNavigation(page, "Main");

		await expect(navigation.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
		await expect(navigation.getByRole("link", { name: "About" })).not.toHaveAttribute("aria-current");
	});

	test("updates the current link after client navigation", async ({ page }) => {
		await page.goto("/en");

		const navigation = getNavigation(page, "Main");

		await expect(navigation.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");

		await navigation.getByRole("link", { name: "About" }).click();
		await expect(page).toHaveURL(/\/en\/about$/);
		await expect(page.getByRole("heading", { level: 1, name: "About" })).toBeVisible();

		await expect(navigation.getByRole("link", { name: "About" })).toHaveAttribute("aria-current", "page");
		await expect(navigation.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
	});

	test("has no menu button on large screens", async ({ page }) => {
		await page.goto("/en");

		await expect(getNavigation(page, "Main").getByRole("link", { name: "About" })).toBeVisible();
		await expect(getNavigation(page, "Main").getByRole("button", { name: "Menu" })).toHaveCount(0);
	});
});

async function getMoreButton(page: Page): Promise<Locator> {
	const button = getNavigation(page, "Main").getByRole("button", { name: "More" });
	await waitForHydration(button);

	return button;
}

test.describe("navigation menu", () => {
	test("shows its links after the button", async ({ page }) => {
		await page.goto("/en");

		const button = await getMoreButton(page);
		const links = getNavigation(page, "Main")
			.getByRole("listitem")
			.filter({ has: page.getByRole("button", { name: "More" }) })
			.getByRole("link");

		await expect(button).toHaveAttribute("aria-expanded", "false");
		await expect(links).toHaveCount(0);

		await button.focus();
		await page.keyboard.press("Enter");

		await expect(button).toHaveAttribute("aria-expanded", "true");
		await expect(links.first()).toBeVisible();

		/** The links follow the button in the document, which the pattern relies on, so they must not be in a portal. */
		await page.keyboard.press("Tab");
		await expect(links.first()).toBeFocused();
	});

	test("closes with Escape and focuses the button", async ({ page }) => {
		await page.goto("/en");

		const button = await getMoreButton(page);
		await button.click();
		await getNavigation(page, "Main").getByRole("link", { name: "Accessibility statement" }).focus();
		await page.keyboard.press("Escape");

		await expect(button).toHaveAttribute("aria-expanded", "false");
		await expect(button).toBeFocused();
	});

	test("closes when focus leaves it", async ({ page }) => {
		await page.goto("/en");

		const button = await getMoreButton(page);
		await button.click();
		await getNavigation(page, "Main").getByRole("link", { name: "Accessibility statement" }).focus();
		await page.keyboard.press("Tab");

		await expect(button).toHaveAttribute("aria-expanded", "false");
	});

	test("closes on clicks outside of it", async ({ page }) => {
		await page.goto("/en");

		const button = await getMoreButton(page);
		await button.click();
		await page.getByRole("main").click({ position: { x: 10, y: 10 } });

		await expect(button).toHaveAttribute("aria-expanded", "false");
	});

	test("closes after following a link and focuses the button", async ({ page }) => {
		await page.goto("/en");

		const button = await getMoreButton(page);
		await button.click();
		await getNavigation(page, "Main").getByRole("link", { name: "Accessibility statement" }).focus();
		await page.keyboard.press("Enter");

		await expect(page.getByRole("heading", { level: 1, name: "Accessibility statement" })).toBeVisible();
		await expect(button).toHaveAttribute("aria-expanded", "false");
		await expect(button).toBeFocused();
	});

	test("has no detectable violations when open", async ({ page }) => {
		await page.goto("/en");

		await (await getMoreButton(page)).click();

		const results = await new AxeBuilder({ page })
			.include("header")
			.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
			.analyze();

		expect(results.violations).toStrictEqual([]);
	});

	test.describe("without javascript", () => {
		test.use({ javaScriptEnabled: false });

		test("shows its links below the label", async ({ page }) => {
			await page.goto("/en");

			await expect(getNavigation(page, "Main").getByText("More").filter({ visible: true })).toBeVisible();
			await expect(getNavigation(page, "Main").getByRole("link", { name: "Accessibility statement" })).toBeVisible();
			await expect(getNavigation(page, "Main").getByRole("button")).toHaveCount(0);
		});
	});

	test.describe("in the mobile menu", () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test("closes with Escape before the mobile menu", async ({ page }) => {
			await page.goto("/en");

			const menuButton = await getMenuButton(page);
			await menuButton.click();
			const button = await getMoreButton(page);
			await button.click();
			await getNavigation(page, "Main").getByRole("link", { name: "Accessibility statement" }).focus();

			await page.keyboard.press("Escape");
			await expect(button).toHaveAttribute("aria-expanded", "false");
			await expect(button).toBeFocused();
			await expect(menuButton).toHaveAttribute("aria-expanded", "true");

			await page.keyboard.press("Escape");
			await expect(menuButton).toHaveAttribute("aria-expanded", "false");
			await expect(menuButton).toBeFocused();
		});

		test("closes with the mobile menu after following a link", async ({ page }) => {
			await page.goto("/en");

			const menuButton = await getMenuButton(page);
			await menuButton.click();
			await (await getMoreButton(page)).click();
			await getNavigation(page, "Main").getByRole("link", { name: "Accessibility statement" }).focus();
			await page.keyboard.press("Enter");

			await expect(page.getByRole("heading", { level: 1, name: "Accessibility statement" })).toBeVisible();
			await expect(menuButton).toHaveAttribute("aria-expanded", "false");
			await expect(menuButton).toBeFocused();

			await menuButton.click();
			await expect(getNavigation(page, "Main").getByRole("button", { name: "More" })).toHaveAttribute(
				"aria-expanded",
				"false",
			);
		});
	});
});

test.describe("mobile menu", () => {
	test.use({ viewport: { width: 390, height: 844 } });

	test("hides the links behind a button inside the navigation landmark", async ({ page }) => {
		await page.goto("/en");

		const button = await getMenuButton(page);

		await expect(button).toHaveAttribute("aria-expanded", "false");
		await expect(getNavigation(page, "Main").getByRole("link")).toHaveCount(0);

		await button.click();

		await expect(button).toHaveAttribute("aria-expanded", "true");
		await expect(getNavigation(page, "Main").getByRole("link")).toHaveText(["Home", "About", "Contact", "Search"]);

		await button.click();

		await expect(button).toHaveAttribute("aria-expanded", "false");
		await expect(getNavigation(page, "Main").getByRole("link")).toHaveCount(0);
	});

	test("names the icon button by its hidden label only", async ({ page }) => {
		await page.goto("/en");

		const button = await getMenuButton(page);

		await expect(button).toHaveAccessibleName("Menu");
		await button.click();
		await expect(button).toHaveAccessibleName("Menu");
	});

	test("responds to clicks next to the icon button, within its larger hit area", async ({ page }) => {
		await page.goto("/en");

		const button = await getMenuButton(page);
		const box = await button.boundingBox();

		expect(box?.width).toBeLessThan(44);

		await page.mouse.click((box?.x ?? 0) - 4, (box?.y ?? 0) + (box?.height ?? 0) / 2);

		await expect(button).toHaveAttribute("aria-expanded", "true");
	});

	test("moves focus from the button into the links", async ({ page }) => {
		await page.goto("/en");

		const button = await getMenuButton(page);
		await button.focus();
		await page.keyboard.press("Enter");
		await page.keyboard.press("Tab");

		await expect(getNavigation(page, "Main").getByRole("link", { name: "Home" })).toBeFocused();
	});

	test("closes with Escape and focuses the button", async ({ page }) => {
		await page.goto("/en");

		const button = await getMenuButton(page);
		await button.click();
		await getNavigation(page, "Main").getByRole("link", { name: "About" }).focus();
		await page.keyboard.press("Escape");

		await expect(button).toHaveAttribute("aria-expanded", "false");
		await expect(button).toBeFocused();
	});

	test("closes after following a link and focuses the button", async ({ page }) => {
		await page.goto("/en");

		const button = await getMenuButton(page);
		await button.click();
		await getNavigation(page, "Main").getByRole("link", { name: "About" }).focus();
		await page.keyboard.press("Enter");

		await expect(page.getByRole("heading", { level: 1, name: "About" })).toBeVisible();
		await expect(button).toHaveAttribute("aria-expanded", "false");
		await expect(button).toBeFocused();
		await expect(getNavigation(page, "Main").getByRole("link")).toHaveCount(0);
	});

	test("closes after following the link to the current page", async ({ page }) => {
		await page.goto("/en/about");

		const button = await getMenuButton(page);
		await button.click();
		await getNavigation(page, "Main").getByRole("link", { name: "About" }).click();

		await expect(button).toHaveAttribute("aria-expanded", "false");
	});

	test("has no detectable violations when open", async ({ page }) => {
		await page.goto("/en");

		await (await getMenuButton(page)).click();

		const results = await new AxeBuilder({ page })
			.include("header")
			.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
			.analyze();

		expect(results.violations).toStrictEqual([]);
	});

	test.describe("without javascript", () => {
		test.use({ javaScriptEnabled: false });

		test("shows the links without a button", async ({ page }) => {
			await page.goto("/en");

			await expect(getNavigation(page, "Main").getByRole("link")).toHaveText([
				"Home",
				"About",
				"Contact",
				"Search",
				"Imprint",
				"Accessibility statement",
			]);
			await expect(getNavigation(page, "Main").getByRole("button")).toHaveCount(0);
		});
	});
});
