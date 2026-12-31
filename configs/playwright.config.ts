import { defineConfig, devices } from "@playwright/test";
import * as v from "valibot";

import { matomoSiteId } from "#/e2e/analytics.ts";
import { findFreePort } from "#/e2e/port.ts";
import { searchCollection } from "#/e2e/search.ts";
import { googleSiteVerification } from "#/e2e/site-verification.ts";

const pinnedPort = v.parse(
	v.optional(v.pipe(v.string(), v.toNumber(), v.integer(), v.minValue(1), v.maxValue(65_533))),
	process.env.E2E_PORT,
);
const port = pinnedPort ?? (await findFreePort(3));
/** Test workers load this file again, and must use the same port. */
process.env.E2E_PORT = String(port);

const baseURL = `http://localhost:${String(port)}`;
const matomoPort = port + 1;
const matomoBaseUrl = `http://localhost:${String(matomoPort)}/`;
const imprintPort = port + 2;
const imprintBaseUrl = `http://localhost:${String(imprintPort)}/`;

const isCI = process.env.CI === "true";
/** Only a server on a port that was set explicitly is known to be a test server of this app. */
const reuseExistingServer = !isCI && pinnedPort != null;

export default defineConfig({
	testDir: "../e2e",
	/** Need a screen reader, see `playwright-screen-reader.config.ts`. */
	testIgnore: "screen-reader/**",
	outputDir: "../test-results",
	snapshotPathTemplate: "{testDir}/snapshots/{testFilePath}-snapshots/{arg}-{projectName}-{platform}{ext}",
	/** Snapshots differ between machines, so baselines are only created and compared on the ci runner. */
	ignoreSnapshots: !isCI,
	updateSnapshots: "none",

	fullyParallel: true,
	workers: isCI ? 2 : undefined,
	retries: isCI ? 2 : 0,
	forbidOnly: isCI,
	reporter: isCI ? [["github"], ["html", { open: "never", outputFolder: "../playwright-report" }]] : "list",

	webServer: [
		{
			command: `bun e2e/matomo-server.ts ${String(matomoPort)}`,
			cwd: "..",
			url: `${matomoBaseUrl}matomo.js`,
			reuseExistingServer,
		},
		{
			command: `bun e2e/imprint-server.ts ${String(imprintPort)}`,
			cwd: "..",
			url: imprintBaseUrl,
			reuseExistingServer,
		},
		{
			/** The standalone output that the `Dockerfile` serves, not `next start`, which runs from the project folder. */
			command: "bun run --sequential build start:standalone",
			cwd: "..",
			env: {
				BUILD_MODE: "standalone",
				BUILD_TARGET: "e2e",
				GOOGLE_SITE_VERIFICATION: googleSiteVerification,
				/**
				 * Not a loopback ip like 127.0.0.1, which breaks the rewrites of the i18n proxy.
				 *
				 * @see {@link https://github.com/vercel/next.js/issues/94745}
				 */
				HOSTNAME: "0.0.0.0",
				IMPRINT_BASE_URL: imprintBaseUrl,
				NEXT_PUBLIC_APP_BASE_URL: baseURL,
				NEXT_PUBLIC_MATOMO_BASE_URL: matomoBaseUrl,
				NEXT_PUBLIC_MATOMO_ID: matomoSiteId,
				PORT: String(port),
				/** Turns on rate limiting by address. Tests set the address in `x-forwarded-for`. */
				TRUSTED_PROXY_COUNT: "1",
				TYPESENSE_COLLECTION: searchCollection,
			},
			url: baseURL,
			timeout: 3 * 60 * 1000,
			reuseExistingServer,
		},
	],

	use: {
		baseURL,
		trace: "on-first-retry",
	},
	projects: [
		/** Prepares what tests share, like the documents of a search index. */
		{ name: "setup", testMatch: /\.setup\.ts$/ },
		{ name: "chromium", use: { ...devices["Desktop Chrome"] }, dependencies: ["setup"] },
		{
			name: "firefox",
			use: {
				...devices["Desktop Firefox"],
				launchOptions: {
					firefoxUserPrefs: {
						/**
						 * Prerendered pages are sent with `stale-while-revalidate`, so when another tab has cached a page, Firefox
						 * serves it from the cache and revalidates it in the background. Playwright reports the revalidation as a
						 * navigation that never finishes, and later actions hang waiting for it.
						 *
						 * @see {@link https://github.com/microsoft/playwright/issues/43995}
						 */
						"network.http.stale_while_revalidate.enabled": false,
					},
				},
			},
			dependencies: ["setup"],
		},
		{ name: "webkit", use: { ...devices["Desktop Safari"] }, dependencies: ["setup"] },
	],
});
