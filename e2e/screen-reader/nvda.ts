import { type NVDAPlaywright, nvdaTest } from "@guidepup/playwright";

/** Attaches everything that NVDA said to the report. */
export const test = nvdaTest.extend<{ spokenPhrases: undefined }>({
	spokenPhrases: [
		async ({ nvda }, use, testInfo) => {
			await use(undefined);

			await testInfo.attach("spoken-phrases.txt", {
				body: (await nvda.spokenPhraseLog()).join("\n"),
				contentType: "text/plain",
			});
		},
		{ auto: true },
	],
});

/**
 * Records everything that NVDA says after the key press, until it is silent for a second. By default, Guidepup only
 * records the first phrase after each of its commands, and nothing that is said later, or after actions of Playwright.
 */
export async function pressEnter(nvda: NVDAPlaywright): Promise<string> {
	await nvda.press("Enter", { capture: true, captureOptions: { initialTimeout: 10_000 } });

	return nvda.lastSpokenPhrase();
}
