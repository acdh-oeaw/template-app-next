import { expect, test } from "@playwright/test";

import { waitForHydration } from "#/e2e/hydration.ts";
import { bridgeCount } from "#/e2e/search.ts";

/** Documents that `search.setup.ts` indexes. */
test.describe("search", () => {
	test("finds the documents that match the query", async ({ page }) => {
		await page.goto("/en/search");
		const main = page.getByRole("main");
		await waitForHydration(main.getByRole("button", { name: "Search", exact: true }));

		await main.getByRole("searchbox", { name: "Search term" }).fill("Vienna");
		await main.getByRole("button", { name: "Search", exact: true }).click();

		await expect(page).toHaveURL(/\/en\/search\?q=Vienna$/);
		await expect(main.getByText("1 result", { exact: true })).toBeVisible();
		await expect(main.getByRole("heading", { level: 2 })).toHaveText(["Vienna"]);
		/** Marks the words that match the query, as text rather than html from Typesense. */
		await expect(main.getByRole("heading", { level: 2 }).locator("mark")).toHaveText(["Vienna"]);
	});

	test("says when no document matches", async ({ page }) => {
		await page.goto("/en/search?q=zzzzzzzz");
		const main = page.getByRole("main");

		await expect(main.getByText("No results", { exact: true })).toBeVisible();
		await expect(main.getByRole("listitem")).toHaveCount(0);
	});

	test("pages through the results", async ({ page }) => {
		await page.goto("/en/search?q=bridge");
		const main = page.getByRole("main");
		const pagination = main.getByRole("navigation", { name: "Pagination" });

		await expect(main.getByText(`${String(bridgeCount)} results`, { exact: true })).toBeVisible();
		await expect(main.getByRole("listitem")).toHaveCount(20);
		await expect(pagination.getByRole("link", { name: "Previous page" })).toHaveCount(0);

		await pagination.getByRole("link", { name: "Next page" }).click();
		await expect(page).toHaveURL(/\/en\/search\?q=bridge&page=2$/);
		await expect(main.getByRole("listitem")).toHaveCount(bridgeCount - 20);
		await expect(pagination.getByRole("link", { name: "Next page" })).toHaveCount(0);

		/** Without the default page, so that the url is canonical. */
		await pagination.getByRole("link", { name: "Previous page" }).click();
		await expect(page).toHaveURL(/\/en\/search\?q=bridge$/);
		await expect(main.getByRole("listitem")).toHaveCount(20);
	});
});
