export const locales = ["en-GB", "de-AT"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en-GB";

/** Shows calendar dates as stored. Pass an explicit `timeZone` for points in time, e.g. event start times. */
export const timeZone = "UTC";

export function getLanguage(locale: Locale): string {
	return new Intl.Locale(locale).language;
}

const rtlScripts = new Set(["Adlm", "Arab", "Hebr", "Mand", "Nkoo", "Rohg", "Syrc", "Thaa"]);

/** Not with `getTextInfo()` of `Intl.Locale`, which not all supported browsers have. */
export function getTextDirection(locale: string): "ltr" | "rtl" {
	const { script } = new Intl.Locale(locale).maximize();

	return script != null && rtlScripts.has(script) ? "rtl" : "ltr";
}
