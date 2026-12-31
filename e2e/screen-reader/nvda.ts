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

/** Runs the action, and returns a function that returns everything that NVDA has said since. */
export async function listen(nvda: NVDAPlaywright, action: () => Promise<unknown>): Promise<() => Promise<string>> {
	const start = (await nvda.spokenPhraseLog()).length;
	await action();

	return async () => (await nvda.spokenPhraseLog()).slice(start).join("\n");
}
