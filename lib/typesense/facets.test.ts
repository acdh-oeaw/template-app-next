import { describe, expect, test } from "bun:test";

import { type AnyFields, formatFacetBy, getFacetCondition, isDisjunctive } from "#/lib/typesense/facets.ts";
import { FilterValueError, getFilterBuilder } from "#/lib/typesense/filter.ts";

const f = getFilterBuilder<AnyFields>();

describe("formatFacetBy", () => {
	test("sorts values alphabetically", () => {
		expect(formatFacetBy("tags")).toBe("tags");
		expect(formatFacetBy({ field: "tags", sort: "alpha" })).toBe("tags(sort_by:_alpha:asc)");
		expect(formatFacetBy({ field: "tags", sort: "alpha", order: "desc" })).toBe("tags(sort_by:_alpha:desc)");
	});

	test("counts ranges, with open bounds", () => {
		const ranges = { old: { lt: 1900 }, early: { gte: 1900, lt: 1950 }, late: { gte: 1950 } };

		expect(formatFacetBy({ field: "year", ranges })).toBe("year(old:[, 1900], early:[1900, 1950], late:[1950, ])");
	});

	test("rejects labels that Typesense would read as part of the expression", () => {
		for (const label of ["19. Jh.", "a:b", "a,b", "`a`", ""]) {
			expect(() => formatFacetBy({ field: "year", ranges: { [label]: { lt: 1900 } } })).toThrow(FilterValueError);
		}
	});
});

describe("getFacetCondition", () => {
	test("matches all selected values in `and` mode, and one of them in `or` mode", () => {
		expect<string | null>(getFacetCondition(f, "tags", { mode: "and", selected: ["city", "art"] })).toBe(
			"(tags:=`city` && tags:=`art`)",
		);
		expect<string | null>(getFacetCondition(f, "tags", { mode: "or", selected: ["city", "art"] })).toBe(
			"tags:=[`city`, `art`]",
		);
		expect<string | null>(getFacetCondition(f, "year", { mode: "or", selected: [1900] })).toBe("year:=[1900]");
	});

	test("matches one of the selected ranges", () => {
		const ranges = { old: { lt: 1900 }, early: { gte: 1900, lt: 1950 } };

		expect<string | null>(getFacetCondition(f, "year", { ranges, selected: ["old", "early"] })).toBe(
			"(year:<1900 || (year:>=1900 && year:<1950))",
		);
		expect(() => getFacetCondition(f, "year", { ranges, selected: ["late"] })).toThrow(FilterValueError);
	});

	test("does not filter without a selection", () => {
		expect<string | null>(getFacetCondition(f, "tags", { mode: "and" })).toBeNull();
		expect<string | null>(getFacetCondition(f, "tags", { mode: "or", selected: [] })).toBeNull();
	});
});

describe("isDisjunctive", () => {
	test("counts facets in `or` mode with a selection by their own search", () => {
		expect(isDisjunctive({ mode: "or", selected: ["city"] })).toBe(true);
		expect(isDisjunctive({ ranges: {}, selected: ["old"] })).toBe(true);
		expect(isDisjunctive({ mode: "or" })).toBe(false);
		expect(isDisjunctive({ mode: "and", selected: ["city"] })).toBe(false);
	});
});
