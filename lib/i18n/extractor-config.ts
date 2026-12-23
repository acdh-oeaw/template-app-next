import type { unstable_extractMessages } from "next-intl/extractor";

import { getLanguage, locales } from "#/lib/i18n/locales.ts";

type ExtractorConfigInput = Parameters<typeof unstable_extractMessages>[0];

/** Shared by the next-intl plugin in `next.config.ts` and eloqnt in `.eloqnt/config.ts`. */
export const extractorConfig = {
	messages: {
		format: "po",
		locales: Array.from(new Set(locales.map((locale) => getLanguage(locale)))),
		path: "./messages",
		/**
		 * The language of the messages in the code, not of the default locale: extracting overwrites the translations of
		 * the source locale with the messages in the code.
		 */
		sourceLocale: "en",
	},
	srcPath: ["./app", "./components", "./lib"],
} satisfies ExtractorConfigInput;
