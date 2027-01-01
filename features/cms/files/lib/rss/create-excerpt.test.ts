import { describe, expect, test } from "bun:test";

import { createExcerpt } from "#/lib/rss/create-excerpt.ts";

describe("createExcerpt", () => {
	test("keeps text that fits, on one line", () => {
		expect(createExcerpt(" One\n\ntwo ", 7)).toBe("One two");
	});

	test("ends after a whole word, within the limit", () => {
		expect(createExcerpt("One two three", 8)).toBe("One two…");
		expect(createExcerpt("One two three", 7)).toBe("One…");
	});

	test("cuts a word that is longer than the limit", () => {
		expect(createExcerpt("Donaudampfschiff", 6)).toBe("Donau…");
	});
});
