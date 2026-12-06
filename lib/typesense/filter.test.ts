import { describe, expect, test } from "bun:test";

import * as v from "valibot";

import { defineCollection } from "#/lib/typesense/collection.ts";
import { FilterValueError, getFilterBuilder } from "#/lib/typesense/filter.ts";

const collection = defineCollection({
	documentSchema: v.object({
		id: v.string(),
		title: v.string(),
		tags: v.array(v.string()),
		year: v.number(),
		isPublished: v.boolean(),
		location: v.tuple([v.number(), v.number()]),
	}),
	fields: { title: {}, tags: {}, year: {}, isPublished: {}, location: {} },
});

const f = getFilterBuilder<typeof collection.fields>();

describe("filter builder", () => {
	test("escapes strings with backticks", () => {
		expect<string | null>(f.eq("title", "Vienna, (Austria) && more")).toBe("title:=`Vienna, (Austria) && more`");
		expect<string | null>(f.in("tags", ["a", "b,c"])).toBe("tags:=[`a`, `b,c`]");
		expect<string | null>(f.notEq("title", "x")).toBe("title:!=`x`");
		expect<string | null>(f.notIn("tags", ["x"])).toBe("tags:!=[`x`]");
	});

	test("filters by the id of documents", () => {
		expect<string | null>(f.notEq("id", "1")).toBe("id:!=`1`");
		expect<string | null>(f.in("id", ["1", "3"])).toBe("id:=[`1`, `3`]");
	});

	test("formats numbers and booleans without backticks", () => {
		expect<string | null>(f.eq("year", 1900)).toBe("year:=1900");
		expect<string | null>(f.in("year", [1900, 1901])).toBe("year:=[1900, 1901]");
		expect<string | null>(f.eq("isPublished", false)).toBe("isPublished:=false");
	});

	test("rejects values that cannot be expressed", () => {
		expect(() => f.eq("title", "a`b")).toThrow(FilterValueError);
		expect(() => f.in("tags", [])).toThrow(FilterValueError);
		expect(() => f.eq("year", Number.NaN)).toThrow(FilterValueError);
		expect(() => f.range("year", { gte: Number.POSITIVE_INFINITY })).toThrow(FilterValueError);
	});

	test("matches words, escaped like exact values", () => {
		expect<string | null>(f.match("title", "Danube Vienna")).toBe("title:`Danube Vienna`");
		expect<string | null>(f.matchAny("tags", ["capital city", "river"])).toBe("tags:[`capital city`, `river`]");
		expect<string | null>(f.notMatch("title", "Vienna (Austria)")).toBe("title:!`Vienna (Austria)`");
	});

	test("matches prefixes of the whole value or of a word, without backticks", () => {
		expect<string | null>(f.startsWith("title", "Vienna b")).toBe("title:=Vienna b*");
		expect<string | null>(f.wordStartsWith("tags", "Dan")).toBe("tags:Dan*");
		expect<string | null>(f.startsWith("title", "Wiener Straße 1")).toBe("title:=Wiener Straße 1*");
	});

	test("rejects prefixes that Typesense would read as part of the expression", () => {
		for (const prefix of ["Vienna) || id:3", "Vi,en", "a`b", "C++", "", " Vienna", "Vienna  b"]) {
			expect(() => f.startsWith("title", prefix)).toThrow(FilterValueError);
		}
	});

	test("includes the bounds of ranges with `gte` and `lte`", () => {
		expect<string | null>(f.range("year", { gte: 1900, lte: 1950 })).toBe("year:[1900..1950]");
		expect<string | null>(f.range("year", { gte: 1900 })).toBe("year:>=1900");
		expect<string | null>(f.range("year", { lte: 1950 })).toBe("year:<=1950");
	});

	test("excludes the bounds of ranges with `gt` and `lt`", () => {
		expect<string | null>(f.range("year", { gt: 1900 })).toBe("year:>1900");
		expect<string | null>(f.range("year", { lt: 1950 })).toBe("year:<1950");
		expect<string | null>(f.range("year", { gte: 1900, lt: 1910 })).toBe("(year:>=1900 && year:<1910)");
	});

	test("filters by the distance from a point", () => {
		expect<string | null>(f.near("location", [48.2, 16.4], { km: 5.5 })).toBe("location:(48.2, 16.4, 5.5 km)");
		expect<string | null>(f.near("location", [48.2, 16.4], { mi: 3 })).toBe("location:(48.2, 16.4, 3 mi)");
	});

	test("filters by a polygon", () => {
		expect<string | null>(
			f.within("location", [
				[48.5, 16],
				[48.5, 17.5],
				[47.9, 17.5],
			]),
		).toBe("location:(48.5, 16, 48.5, 17.5, 47.9, 17.5)");
	});

	test("combines conditions, and leaves out those that are not set", () => {
		/** Like `tags.length > 0 && f.in("tags", tags)` without tags. */
		expect<string | null>(f.and(f.eq("year", 1900), false, null, undefined)).toBe("year:=1900");
		expect<string | null>(f.and(f.eq("year", 1900), f.or(f.eq("title", "a"), f.eq("title", "b")))).toBe(
			"(year:=1900 && (title:=`a` || title:=`b`))",
		);
		expect<string | null>(f.and()).toBeNull();
		expect<string | null>(f.or(false)).toBeNull();
	});

	test("wraps raw expressions, so that they combine with others", () => {
		expect<string | null>(f.and(f.raw("year:>1900 || year:<1800"), f.eq("isPublished", true))).toBe(
			"((year:>1900 || year:<1800) && isPublished:=true)",
		);
	});
});
