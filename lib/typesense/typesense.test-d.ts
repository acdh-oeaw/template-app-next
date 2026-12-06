/** Type tests for collections and searches. Only type checked, not run, because `bun test` does not match the file name. */

import * as v from "valibot";

import { defineCollection, type DocumentInputOf, type DocumentOf } from "#/lib/typesense/collection.ts";
import type { HighlightSegment } from "#/lib/typesense/highlight.ts";
import { defineSearch, type TypesenseSearchClient } from "#/lib/typesense/search-client.ts";

const documentSchema = v.object({
	id: v.string(),
	title: v.string(),
	body: v.string(),
	tags: v.array(v.string()),
	year: v.optional(v.pipe(v.number(), v.integer())),
	views: v.number(),
	isPublished: v.boolean(),
	location: v.optional(v.tuple([v.number(), v.number()])),
	persons: v.array(v.object({ name: v.string(), hobbies: v.array(v.string()) })),
	createdAt: v.pipe(
		v.string(),
		v.isoTimestamp(),
		v.transform((value) => new Date(value)),
	),
	notes: v.optional(v.string()),
});

const collection = defineCollection({
	documentSchema,
	fields: {
		title: { sort: true },
		body: {},
		tags: { facet: true },
		year: { facet: true, type: "int32" },
		views: { sort: false },
		isPublished: {},
		location: {},
		"persons.name": { facet: true },
		"persons.hobbies": {},
	},
	defaultSortingField: "year",
});

declare const client: TypesenseSearchClient;

/** Documents to index have the input of the schema, and search results its output. */
export const document: DocumentInputOf<typeof collection> = {
	id: "1",
	title: "Vienna",
	body: "A city.",
	tags: ["city"],
	views: 1,
	isPublished: true,
	persons: [{ name: "Ada", hobbies: ["math"] }],
	createdAt: "2026-01-01T00:00:00Z",
};

export const createdAt: Date = ({} as DocumentOf<typeof collection>).createdAt;

/** Assignable both ways, so exactly these fields. */
type Equal<TActual, TExpected extends TActual> = [TExpected, TActual] extends [TActual, TExpected] ? true : never;

export const queryFields: Equal<
	(typeof collection.queryFields)[number],
	"title" | "body" | "tags" | "persons.name" | "persons.hobbies"
> = true;
export const facetFields: Equal<(typeof collection.facetFields)[number], "tags" | "year" | "persons.name"> = true;
/** Not strings without `sort: true`, numbers with `sort: false`, or fields in arrays. */
export const sortFields: Equal<(typeof collection.sortFields)[number], "title" | "year" | "isPublished"> = true;
export const filterFields: Equal<
	(typeof collection.filterFields)[number],
	"title" | "body" | "tags" | "year" | "views" | "isPublished" | "persons.name" | "persons.hobbies"
> = true;
/** Like the options of a select, which only accepts fields of the collection. */
export const sortBySchema = v.picklist(collection.sortFields);

export const unknownPath = defineCollection({
	documentSchema,
	// @ts-expect-error -- not a path of the document schema
	fields: { "persons.age": {} },
});

export const objectPath = defineCollection({
	documentSchema,
	// @ts-expect-error -- objects are not fields, their fields are
	fields: { persons: {} },
});

export const stringType = defineCollection({
	documentSchema,
	// @ts-expect-error -- only numbers have a `type`
	fields: { title: { type: "int32" } },
});

export const sortedArray = defineCollection({
	documentSchema,
	// @ts-expect-error -- fields in arrays cannot be sorted by
	fields: { "persons.name": { sort: true } },
});

export const sortedByString = defineCollection({
	documentSchema,
	fields: { title: { sort: true } },
	// @ts-expect-error -- strings cannot be the default sorting field
	defaultSortingField: "title",
});

export async function search(): Promise<void> {
	const result = await client.search(collection, "documents", {
		q: "vienna",
		queryBy: ["title", "body", "tags", "persons.name", "persons.hobbies"],
		filterBy: (f) =>
			f.and(
				f.in("tags", ["city"]),
				f.eq("persons.hobbies", "math"),
				f.match("body", "capital city"),
				f.wordStartsWith("persons.name", "Ad"),
				f.range("year", { gte: 1900 }),
				f.eq("isPublished", true),
				f.near("location", [48.2, 16.4], { km: 10 }),
			),
		facetBy: ["tags", "year", "persons.name"],
		sortBy: [
			{ field: "title", order: "asc" },
			{ field: "year", order: "desc" },
			{ field: "location", from: [48.2, 16.4], order: "asc" },
		],
		highlightFields: ["body", "tags", "persons.name", "persons.hobbies"],
	});

	const hit = result.hits[0]!;
	hit.document.title satisfies string;
	hit.document.notes satisfies string | undefined;
	hit.highlights.body satisfies Array<HighlightSegment> | undefined;
	hit.highlights.tags satisfies Array<Array<HighlightSegment>> | undefined;
	/** A name for each person, and hobbies for each person. */
	hit.highlights.persons?.[0]?.name satisfies Array<HighlightSegment> | undefined;
	hit.highlights.persons?.[0]?.hobbies satisfies Array<Array<HighlightSegment>> | undefined;
	// @ts-expect-error -- not in `highlightFields`
	void hit.highlights.title;

	hit.distances.location satisfies number;
	// @ts-expect-error -- not sorted by distance
	void hit.distances.title;

	result.facets["persons.name"] satisfies Array<{ value: string; count: number }>;
	// @ts-expect-error -- not in `facetBy`
	void result.facets.title;
}

export async function queryOptions(): Promise<void> {
	const result = await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title", { field: "body", prefix: false, typos: 1, weight: 1 }],
		highlightFields: ["body"],
	});

	result.hits[0]?.highlights.body satisfies Array<HighlightSegment> | undefined;

	// @ts-expect-error -- only fields with `infix: true`
	await client.search(collection, "documents", { q: "a", queryBy: [{ field: "title", infix: "fallback" }] });

	// @ts-expect-error -- Typesense supports at most 2 typos
	await client.search(collection, "documents", { q: "a", queryBy: [{ field: "title", typos: 3 }] });

	// @ts-expect-error -- not a query field
	await client.search(collection, "documents", { q: "a", queryBy: [{ field: "year", weight: 1 }] });
}

export async function invalidFields(): Promise<void> {
	// @ts-expect-error -- Typesense only highlights fields that are queried
	await client.search(collection, "documents", { q: "a", queryBy: ["title"], highlightFields: ["body"] });

	await client.multiSearch([
		// @ts-expect-error -- also in `defineSearch()`
		defineSearch(collection, "documents", { q: "a", queryBy: ["title"], highlightFields: ["body"] }),
	]);

	// @ts-expect-error -- numbers cannot be queried
	await client.search(collection, "documents", { q: "a", queryBy: ["year"] });

	// @ts-expect-error -- fields that are not indexed cannot be queried
	await client.search(collection, "documents", { q: "a", queryBy: ["notes"] });

	// @ts-expect-error -- not a facet
	await client.search(collection, "documents", { q: "a", queryBy: ["title"], facetBy: ["body"] });

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- strings without `sort: true` cannot be sorted by
		sortBy: [{ field: "body", order: "asc" }],
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- numbers with `sort: false` cannot be sorted by
		sortBy: [{ field: "views", order: "asc" }],
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- a string for a number field
		filterBy: (f) => f.eq("year", "1900"),
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- ids are strings
		filterBy: (f) => f.eq("id", 1),
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- ids only match exactly
		filterBy: (f) => f.match("id", "1"),
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- word and prefix matching only for strings
		filterBy: (f) => f.startsWith("year", "19"),
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- ranges only for numbers
		filterBy: (f) => f.range("title", { gte: 1 }),
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- a range needs a bound
		filterBy: (f) => f.range("year", {}),
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		filterBy: (f) => {
			const polygon = [
				[48.5, 16],
				[48.5, 17.5],
			] as const;

			// @ts-expect-error -- a polygon needs at least three points
			return f.within("location", polygon);
		},
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- at most one lower bound
		filterBy: (f) => f.range("year", { gt: 1900, gte: 1900 }),
	});
}

export async function multiSearch(): Promise<void> {
	const [results, facets] = await client.multiSearch([
		defineSearch(collection, "documents", { q: "vienna", queryBy: ["title"], highlightFields: ["title"] }),
		defineSearch(collection, "documents", {
			q: "*",
			queryBy: ["title"],
			filterBy: (f) => f.eq("isPublished", true),
			facetBy: ["tags"],
		}),
	]);

	results.hits[0]?.highlights.title satisfies Array<HighlightSegment> | undefined;
	facets.facets.tags satisfies Array<{ value: string; count: number }>;
	// @ts-expect-error -- not in `facetBy` of this search
	void results.facets.tags;
}

export async function facets(): Promise<void> {
	const result = await client.search(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		facetBy: [
			{ field: "tags", sort: "alpha" },
			{ field: "year", ranges: { old: { lt: 1900 }, new: { gte: 1900 } } },
		],
		facetQuery: { field: "tags", prefix: "ci" },
	});

	/** The labels of the ranges. */
	result.facets.year[0]?.value satisfies "old" | "new" | undefined;
	result.facets.tags[0]?.value satisfies string | undefined;
	result.facetStats.year?.min satisfies number | undefined;
	// @ts-expect-error -- stats only for number facets
	void result.facetStats.tags;

	/** Fields and objects in the same list. */
	await client.search(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		facetBy: ["year", { field: "tags", sort: "alpha" }],
		facetQuery: { field: "tags", prefix: "ci" },
	});
}

export async function invalidFacets(): Promise<void> {
	await client.search(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		// @ts-expect-error -- only strings are sorted alphabetically
		facetBy: [{ field: "year", sort: "alpha" }],
	});

	await client.search(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		// @ts-expect-error -- only numbers have ranges
		facetBy: [{ field: "tags", ranges: { a: { lt: 1 } } }],
	});

	await client.search(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		facetBy: ["tags", "year"],
		// @ts-expect-error -- only string facets in `facetBy`
		facetQuery: { field: "year", prefix: "19" },
	});

	await client.search(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		facetBy: ["tags"],
		// @ts-expect-error -- not in `facetBy`
		facetQuery: { field: "persons.name", prefix: "Ad" },
	});
}

export async function facetedSearch(tags: Array<string>): Promise<void> {
	const result = await client.facetedSearch(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		facets: {
			tags: { mode: "or", selected: tags, sort: "alpha" },
			"persons.name": { mode: "and", selected: ["Ada"] },
			year: { ranges: { old: { lt: 1900 }, new: { gte: 1900 } }, selected: ["old"] },
		},
	});

	result.facets.tags satisfies Array<{ value: string; count: number }>;
	result.facets.year[0]?.value satisfies "old" | "new" | undefined;
	// @ts-expect-error -- not a facet of this search
	void result.facets.title;

	await client.facetedSearch(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		// @ts-expect-error -- not a range of the facet
		facets: { year: { ranges: { old: { lt: 1900 } }, selected: ["new"] } },
	});

	await client.facetedSearch(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		// @ts-expect-error -- a number for a string facet
		facets: { tags: { mode: "or", selected: [1] } },
	});

	await client.facetedSearch(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		// @ts-expect-error -- not a facet field
		facets: { body: { mode: "or" } },
	});
}

export async function groupedSearch(): Promise<void> {
	const result = await client.groupedSearch(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		groupBy: ["year", "tags", "persons.name"],
		highlightFields: ["title"],
	});

	const group = result.groups[0]!;
	group.key satisfies [number, Array<string>, Array<string>] | [];
	group.hits[0]?.highlights.title satisfies Array<HighlightSegment> | undefined;
	result.foundDocuments satisfies number;

	// @ts-expect-error -- only facet fields
	await client.groupedSearch(collection, "documents", { q: "*", queryBy: ["title"], groupBy: ["title"] });
}

export async function excludeFields(): Promise<void> {
	const result = await client.search(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		/** Also fields that are not indexed. */
		excludeFields: ["body", "notes"],
	});

	result.hits[0]?.document.title satisfies string | undefined;
	// @ts-expect-error -- excluded
	void result.hits[0]?.document.body;

	const [excluded] = await client.multiSearch([
		defineSearch(collection, "documents", { q: "*", queryBy: ["title"], excludeFields: ["body"] }),
	]);
	// @ts-expect-error -- excluded in `defineSearch()`
	void excluded.hits[0]?.document.body;

	// @ts-expect-error -- nested paths and `id` cannot be excluded
	await client.search(collection, "documents", { q: "*", queryBy: ["title"], excludeFields: ["persons.name", "id"] });
}

export async function includeFields(): Promise<void> {
	const result = await client.search(collection, "documents", { q: "*", queryBy: ["title"], includeFields: ["title"] });

	result.hits[0]?.document satisfies { id: string; title: string } | undefined;
	// @ts-expect-error -- not included
	void result.hits[0]?.document.body;

	const ids = await client.search(collection, "documents", { q: "*", queryBy: ["title"], includeFields: ["id"] });
	ids.hits[0]?.document satisfies { id: string } | undefined;
	// @ts-expect-error -- only the id
	void ids.hits[0]?.document.title;

	const document = await client.getDocument(collection, "documents", "1");
	document?.createdAt satisfies Date | undefined;
}

export async function facetedSearchWithFacetQuery(): Promise<void> {
	await client.facetedSearch(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		facets: { tags: { mode: "or" }, year: { mode: "or" } },
		facetQuery: { field: "tags", prefix: "Leopold I." },
	});

	await client.facetedSearch(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		facets: { tags: { mode: "or" }, year: { mode: "or" } },
		// @ts-expect-error -- only string facets
		facetQuery: { field: "year", prefix: "19" },
	});

	await client.facetedSearch(collection, "documents", {
		q: "*",
		queryBy: ["title"],
		facets: { tags: { mode: "or" } },
		// @ts-expect-error -- not in `facets`
		facetQuery: { field: "persons.name", prefix: "Ad" },
	});
}

const people = defineCollection({
	documentSchema: v.object({ id: v.string(), name: v.string() }),
	fields: { name: {} },
});

export async function unionSearch(): Promise<void> {
	const result = await client.unionSearch([
		defineSearch(collection, "documents", { q: "*", queryBy: ["title"], highlightFields: ["title"] }),
		defineSearch(people, "people", { q: "*", queryBy: ["name"] }),
	]);

	for (const hit of result.hits) {
		if (hit.searchIndex === 0) {
			hit.document.createdAt satisfies Date;
			hit.highlights.title satisfies Array<HighlightSegment> | undefined;
		} else {
			hit.document.name satisfies string;
			// @ts-expect-error -- a person has no title
			void hit.document.title;
		}
	}

	await client.unionSearch([
		// @ts-expect-error -- Typesense ignores facets in a union search
		defineSearch(collection, "documents", { q: "*", queryBy: ["title"], facetBy: ["tags"] }),
	]);
}

export async function fullHighlights(): Promise<void> {
	const result = await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title", "body"],
		highlightFields: ["title", { field: "body", full: true }],
	});

	result.hits[0]?.highlights.body satisfies Array<HighlightSegment> | undefined;
	result.hits[0]?.highlights.title satisfies Array<HighlightSegment> | undefined;

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- not in `queryBy`
		highlightFields: [{ field: "body", full: true }],
	});

	await client.search(collection, "documents", {
		q: "a",
		queryBy: ["title"],
		// @ts-expect-error -- Typesense silently ignores unknown types
		textMatchType: "best",
	});
}
