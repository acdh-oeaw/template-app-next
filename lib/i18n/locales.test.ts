import { describe, expect, test } from "bun:test";

import { getTextDirection } from "#/lib/i18n/locales.ts";

describe("getTextDirection", () => {
	test.each([
		["en-GB", "ltr"],
		["de-AT", "ltr"],
		["ar", "rtl"],
		["he-IL", "rtl"],
		["pa-PK", "rtl"],
		["pa-IN", "ltr"],
	] as const)("%s is %s", (locale, direction) => {
		expect(getTextDirection(locale)).toBe(direction);
	});
});
