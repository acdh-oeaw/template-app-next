import { withGuidepup } from "@guidepup/playwright";
import { devices } from "@playwright/test";

import config from "#/configs/playwright.config.ts";

/** Runs one test at a time in a visible browser, because a screen reader only reads the focused window. */
export default withGuidepup({
	testDir: "../e2e/screen-reader",
	outputDir: "../test-results",
	forbidOnly: config.forbidOnly,
	/** Screen readers sometimes miss a key press. */
	retries: config.retries,
	reporter: config.reporter,
	reportSlowTests: null,
	timeout: 3 * 60 * 1000,
	webServer: config.webServer,
	use: {
		baseURL: config.use?.baseURL,
		trace: "on-first-retry",
	},
	projects: [{ name: "nvda", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
});
