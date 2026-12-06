import { describe, expect, test } from "bun:test";

import { highlightEndTag as end, parseHighlight, highlightStartTag as start } from "#/lib/typesense/highlight.ts";

describe("parseHighlight", () => {
	test("splits a snippet into matches and the text between them", () => {
		expect(parseHighlight(`Vienna by the ${start}Danube${end}, a ${start}river${end}`)).toStrictEqual([
			{ text: "Vienna by the ", isMatch: false },
			{ text: "Danube", isMatch: true },
			{ text: ", a ", isMatch: false },
			{ text: "river", isMatch: true },
		]);
	});

	test("returns text without matches as one segment", () => {
		expect(parseHighlight("Vienna")).toStrictEqual([{ text: "Vienna", isMatch: false }]);
		expect(parseHighlight("")).toStrictEqual([]);
	});

	test("keeps html as text", () => {
		expect(parseHighlight(`<b>${start}a${end}</b>`)).toStrictEqual([
			{ text: "<b>", isMatch: false },
			{ text: "a", isMatch: true },
			{ text: "</b>", isMatch: false },
		]);
	});
});
