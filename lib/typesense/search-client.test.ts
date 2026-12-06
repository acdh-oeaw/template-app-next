import { describe, expect, test } from "bun:test";

import * as v from "valibot";

import { AbortError, HttpError } from "#/lib/request/errors.ts";
import { defineCollection } from "#/lib/typesense/collection.ts";
import { CollectionNotFoundError } from "#/lib/typesense/errors.ts";
import { createFakeFetch, json } from "#/lib/typesense/fake-fetch.ts";
import { highlightEndTag as end, highlightStartTag as start } from "#/lib/typesense/highlight.ts";
import { createTypesenseSearchClient, defineSearch } from "#/lib/typesense/search-client.ts";

const collection = defineCollection({
	documentSchema: v.object({
		id: v.string(),
		title: v.string(),
		tags: v.array(v.string()),
		year: v.optional(v.pipe(v.number(), v.integer())),
		location: v.optional(v.tuple([v.number(), v.number()])),
	}),
	fields: {
		title: { sort: true },
		tags: { facet: true },
		year: { facet: true },
		location: {},
	},
});

const document = { id: "1", title: "Vienna by the Danube", tags: ["city", "river"], year: 1900 };

const response = {
	found: 1,
	out_of: 3,
	page: 1,
	hits: [
		{
			document,
			highlight: {
				title: { snippet: `Vienna by the ${start}Danube${end}`, matched_tokens: ["Danube"] },
				tags: [
					{ snippet: "city", matched_tokens: [] },
					{ snippet: `${start}river${end}`, matched_tokens: ["river"] },
				],
			},
		},
	],
	facet_counts: [{ field_name: "tags", counts: [{ value: "city", count: 1, highlighted: "city" }] }],
};

describe("search", () => {
	test("sends the params, with the api key in a header", async () => {
		const { fetch, calls } = createFakeFetch([json(response)]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		await client.search(collection, "places", {
			q: "danube",
			queryBy: ["title", "tags"],
			filterBy: (f) => f.and(f.in("tags", ["city"]), f.range("year", { gte: 1900 })),
			facetBy: ["tags", "year"],
			maxFacetValues: 20,
			sortBy: [
				{ field: "year", order: "desc" },
				{ field: "location", from: [48.2, 16.4], order: "asc" },
			],
			highlightFields: ["title"],
			page: 2,
			perPage: 5,
			additionalParams: { num_typos: 1 },
		});

		const { url, headers } = calls[0]!;
		expect(url.pathname).toBe("/collections/places/documents/search");
		expect(Object.fromEntries(url.searchParams)).toStrictEqual({
			num_typos: "1",
			q: "danube",
			query_by: "title,tags",
			filter_by: "(tags:=[`city`] && year:>=1900)",
			facet_by: "tags,year",
			/** One more, to know whether there are more. */
			max_facet_values: "21",
			sort_by: "year:desc,location(48.2, 16.4):asc",
			highlight_fields: "title",
			highlight_start_tag: start,
			highlight_end_tag: end,
			enable_highlight_v1: "false",
			page: "2",
			per_page: "5",
		});
		expect(headers.get("x-typesense-api-key")).toBe("key");
	});

	test("sends the options of the queried fields as lists, with defaults for fields without them", async () => {
		const codes = defineCollection({
			documentSchema: v.object({ id: v.string(), title: v.string(), body: v.string(), code: v.string() }),
			fields: { title: {}, body: {}, code: { infix: true } },
		});
		const { fetch, calls } = createFakeFetch([json({ ...response, hits: [] }), json({ ...response, hits: [] })]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		await client.search(codes, "codes", {
			q: "vien",
			queryBy: ["title", { field: "body", prefix: false, typos: 1 }, { field: "code", infix: "fallback" }],
		});
		await client.search(codes, "codes", {
			q: "vien",
			queryBy: [
				{ field: "title", weight: 2 },
				{ field: "body", weight: 0 },
			],
		});

		expect(Object.fromEntries(calls[0]!.url.searchParams)).toMatchObject({
			query_by: "title,body,code",
			prefix: "true,false,true",
			num_typos: "2,1,2",
			infix: "off,off,fallback",
		});
		expect(calls[0]!.url.searchParams.has("query_by_weights")).toBe(false);
		expect(calls[1]!.url.searchParams.get("query_by_weights")).toBe("2,0");
		expect(calls[1]!.url.searchParams.has("prefix")).toBe(false);
	});

	test("rejects weights that Typesense would ignore", async () => {
		const { fetch } = createFakeFetch([]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const partial: unknown = await client
			.search(collection, "places", { q: "*", queryBy: [{ field: "title", weight: 2 }, "tags"] })
			.catch((error: unknown) => error);
		const fraction: unknown = await client
			.search(collection, "places", { q: "*", queryBy: [{ field: "title", weight: 1.5 }] })
			.catch((error: unknown) => error);

		expect(partial).toBeInstanceOf(TypeError);
		expect(fraction).toBeInstanceOf(TypeError);
	});

	test("pins and hides documents, and marks pinned hits", async () => {
		const { fetch, calls } = createFakeFetch([
			json({ ...response, hits: [{ document, highlight: {}, curated: true }] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.search(collection, "places", {
			q: "*",
			queryBy: ["title"],
			pinnedHits: [
				{ id: "1", position: 1 },
				{ id: "4", position: 3 },
			],
			hiddenHits: ["2", "3"],
		});

		expect(calls[0]!.url.searchParams.get("pinned_hits")).toBe("1:1,4:3");
		expect(calls[0]!.url.searchParams.get("hidden_hits")).toBe("2,3");
		expect(result.hits[0]?.isCurated).toBe(true);
	});

	test("rejects pinned and hidden hits that Typesense cannot read", async () => {
		const { fetch } = createFakeFetch([]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });
		const search = async (params: {
			pinnedHits?: Array<{ id: string; position: number }>;
			hiddenHits?: Array<string>;
		}) =>
			client.search(collection, "places", { q: "*", queryBy: ["title"], ...params }).catch((error: unknown) => error);

		const reasons = await Promise.all([
			search({ hiddenHits: ["a,b"] }),
			search({ pinnedHits: [{ id: "a:b", position: 1 }] }),
			search({ pinnedHits: [{ id: "1", position: 0 }] }),
			search({ pinnedHits: [{ id: "1", position: 1.5 }] }),
		]);

		for (const reason of reasons) {
			expect(reason).toBeInstanceOf(TypeError);
		}
	});

	test("asks for no highlights without `highlightFields`", async () => {
		const { fetch, calls } = createFakeFetch([json({ ...response, hits: [] })]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		await client.search(collection, "places", { q: "*", queryBy: ["title"] });

		expect(calls[0]!.url.searchParams.get("highlight_fields")).toBe("none");
		expect(calls[0]!.url.searchParams.has("filter_by")).toBe(false);
	});

	test("returns validated documents, highlights and facets", async () => {
		const { fetch } = createFakeFetch([json(response)]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.search(collection, "places", {
			q: "danube",
			queryBy: ["title", "tags"],
			facetBy: ["tags", "year"],
			highlightFields: ["title", "tags"],
		});

		expect(result).toStrictEqual({
			found: 1,
			outOf: 3,
			page: 1,
			hits: [
				{
					document,
					highlights: {
						title: [
							{ text: "Vienna by the ", isMatch: false },
							{ text: "Danube", isMatch: true },
						],
						tags: [[{ text: "city", isMatch: false }], [{ text: "river", isMatch: true }]],
					},
					distances: {},
					isCurated: false,
				},
			],
			/** A facet without values is an empty list, not missing. */
			facets: { tags: [{ value: "city", count: 1 }], year: [] },
			facetStats: {},
			facetHasMore: { tags: false, year: false },
		});
	});

	test("returns highlights in the shape of the document, with an entry for each item of an array", async () => {
		const persons = defineCollection({
			documentSchema: v.object({
				id: v.string(),
				persons: v.array(v.object({ name: v.optional(v.string()), hobbies: v.array(v.string()) })),
			}),
			fields: { "persons.name": {}, "persons.hobbies": {} },
		});
		const highlight = {
			persons: [
				{},
				{
					name: { snippet: `${start}Ada${end}`, matched_tokens: ["Ada"] },
					hobbies: [{ snippet: `${start}math${end}`, matched_tokens: ["math"] }],
				},
			],
		};
		const { fetch } = createFakeFetch([
			json({
				...response,
				hits: [{ document: { id: "1", persons: [{ hobbies: [] }, { name: "Ada", hobbies: ["math"] }] }, highlight }],
			}),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.search(persons, "persons", {
			q: "ada",
			queryBy: ["persons.name", "persons.hobbies"],
			highlightFields: ["persons.name", "persons.hobbies"],
		});

		expect(result.hits[0]?.highlights).toStrictEqual({
			persons: [{}, { name: [{ text: "Ada", isMatch: true }], hobbies: [[{ text: "math", isMatch: true }]] }],
		});
	});

	test("returns the distance of each hit, when sorting by distance", async () => {
		const { fetch } = createFakeFetch([
			json({ ...response, hits: [{ document, highlight: {}, geo_distance_meters: { location: 54_819 } }] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.search(collection, "places", {
			q: "*",
			queryBy: ["title"],
			sortBy: [{ field: "location", from: [48.2, 16.4], order: "asc" }],
		});

		expect(result.hits[0]?.distances.location).toBe(54_819);
	});

	test("sends facet options, and returns facet stats and the highlights of a facet query", async () => {
		const { fetch, calls } = createFakeFetch([
			json({
				...response,
				facet_counts: [
					{
						field_name: "tags",
						counts: [{ value: "city", count: 2, highlighted: `${start}ci${end}ty` }],
						stats: { total_values: 1 },
					},
					{
						field_name: "year",
						counts: [{ value: "old", count: 1, highlighted: "" }],
						stats: { min: 1850, max: 1990, avg: 1913.75, sum: 7655, total_values: 2 },
					},
				],
			}),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.search(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facetBy: [
				{ field: "tags", sort: "alpha" },
				{ field: "year", ranges: { old: { lt: 1900 }, new: { gte: 1900 } } },
			],
			facetQuery: { field: "tags", prefix: "ci" },
		});

		expect(calls[0]!.url.searchParams.get("facet_by")).toBe(
			"tags(sort_by:_alpha:asc),year(old:[, 1900], new:[1900, ])",
		);
		expect(calls[0]!.url.searchParams.get("facet_query")).toBe("tags:ci");
		expect(result.facets).toStrictEqual({
			tags: [
				{
					value: "city",
					count: 2,
					highlight: [
						{ text: "ci", isMatch: true },
						{ text: "ty", isMatch: false },
					],
				},
			],
			/** Also ranges without documents, which Typesense leaves out. */
			year: [
				{ value: "old", count: 1 },
				{ value: "new", count: 0 },
			],
		});
		expect(result.facetStats).toStrictEqual({ year: { min: 1850, max: 1990, avg: 1913.75, sum: 7655 } });
	});

	test("validates documents without the excluded fields", async () => {
		const { title: _title, ...withoutTitle } = document;
		const { fetch, calls } = createFakeFetch([
			json({ ...response, hits: [{ document: withoutTitle, highlight: {} }] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.search(collection, "places", { q: "*", queryBy: ["tags"], excludeFields: ["title"] });

		expect(calls[0]!.url.searchParams.get("exclude_fields")).toBe("title");
		expect(result.hits[0]?.document).toStrictEqual(withoutTitle);
	});

	test("returns at most `maxFacetValues` values, and whether there are more", async () => {
		const { fetch, calls } = createFakeFetch([
			json({
				...response,
				facet_counts: [
					{
						field_name: "tags",
						counts: ["a", "b", "c"].map((value) => {
							return { value, count: 1 };
						}),
					},
				],
			}),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.search(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facetBy: [
				"tags",
				{ field: "year", ranges: { a: { lt: 1 }, b: { gte: 1, lt: 2 }, c: { gte: 2, lt: 3 }, d: { gte: 3 } } },
			],
			maxFacetValues: 2,
		});

		/** At least the number of ranges, which Typesense would leave out otherwise. */
		expect(calls[0]!.url.searchParams.get("max_facet_values")).toBe("4");
		expect(result.facets.tags.map(({ value }) => value)).toStrictEqual(["a", "b"]);
		expect(result.facetHasMore).toStrictEqual({ tags: true, year: false });
		expect(result.facets.year.map(({ value }) => value)).toStrictEqual(["a", "b", "c", "d"]);
	});

	test("sends facet queries as users type them, and leaves out empty ones", async () => {
		const { fetch, calls } = createFakeFetch([json({ ...response, hits: [] }), json({ ...response, hits: [] })]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		await client.search(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facetBy: ["tags"],
			facetQuery: { field: "tags", prefix: "Kammerdiener (Kai" },
		});
		await client.search(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facetBy: ["tags"],
			facetQuery: { field: "tags", prefix: " " },
		});

		expect(calls[0]!.url.searchParams.get("facet_query")).toBe("tags:Kammerdiener (Kai");
		expect(calls[1]!.url.searchParams.has("facet_query")).toBe(false);
	});

	test("validates documents with only the included fields and the id", async () => {
		const { fetch, calls } = createFakeFetch([json({ ...response, hits: [{ document: { id: "1", year: 1900 } }] })]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.search(collection, "places", { q: "*", queryBy: ["title"], includeFields: ["year"] });

		expect(calls[0]!.url.searchParams.get("include_fields")).toBe("id,year");
		expect(result.hits[0]?.document).toStrictEqual({ id: "1", year: 1900 });
	});

	test("rejects including and excluding fields at once, which Typesense would combine", async () => {
		const { fetch, calls } = createFakeFetch([]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const reason: unknown = await client
			.search(collection, "places", { q: "*", queryBy: ["title"], includeFields: ["year"], excludeFields: ["tags"] })
			.catch((error: unknown) => error);

		expect(reason).toBeInstanceOf(TypeError);
		expect(calls).toHaveLength(0);
	});

	test("rejects documents that don't match the collection", async () => {
		const { fetch } = createFakeFetch([json({ ...response, hits: [{ document: { id: "1" }, highlight: {} }] })]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const reason: unknown = await client
			.search(collection, "places", { q: "*", queryBy: ["title"] })
			.catch((error: unknown) => error);

		expect(reason).toBeInstanceOf(v.ValiError);
	});

	test("throws a `CollectionNotFoundError` for a missing collection, but not for a missing field", async () => {
		const { fetch } = createFakeFetch([
			json({ message: "Collection not found" }, 404),
			json({ message: "Could not find a field named `x` in the schema." }, 404),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const params = { q: "*", queryBy: ["title"] } as const;

		const missingCollection: unknown = await client
			.search(collection, "places", params)
			.catch((error: unknown) => error);
		const missingField: unknown = await client.search(collection, "places", params).catch((error: unknown) => error);

		expect(missingCollection).toBeInstanceOf(CollectionNotFoundError);
		expect(missingField).toBeInstanceOf(HttpError);
		expect(missingField).not.toBeInstanceOf(CollectionNotFoundError);
	});
});

describe("multiSearch", () => {
	test("sends all searches in one request, and returns their results in order", async () => {
		const { fetch, calls } = createFakeFetch([
			json({ results: [response, { ...response, found: 7, hits: [], facet_counts: [] }] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const [first, second] = await client.multiSearch([
			defineSearch(collection, "places", { q: "danube", queryBy: ["title"] }),
			defineSearch(collection, "places", { q: "*", queryBy: ["title"], facetBy: ["tags"], perPage: 0 }),
		]);

		expect(calls[0]!.method).toBe("POST");
		expect(JSON.parse(calls[0]!.body!)).toMatchObject({
			searches: [
				{ collection: "places", q: "danube", query_by: "title" },
				{ collection: "places", q: "*", facet_by: "tags", per_page: 0 },
			],
		});
		expect(first.hits[0]?.document).toStrictEqual(document);
		expect(second.found).toBe(7);
		expect(second.facets).toStrictEqual({ tags: [] });
	});

	test("throws for a search that failed, which Typesense responds to with 200", async () => {
		const { fetch } = createFakeFetch([
			json({ results: [response, { code: 404, error: "Collection not found" }] }),
			json({ results: [{ code: 400, error: "Parameter `q` is required." }] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const missing: unknown = await client
			.multiSearch([
				defineSearch(collection, "places", { q: "*", queryBy: ["title"] }),
				defineSearch(collection, "missing", { q: "*", queryBy: ["title"] }),
			])
			.catch((error: unknown) => error);
		const invalid: unknown = await client
			.multiSearch([defineSearch(collection, "places", { q: "", queryBy: ["title"] })])
			.catch((error: unknown) => error);

		expect(missing).toBeInstanceOf(CollectionNotFoundError);
		expect((invalid as Error).message).toContain("failed with 400");
	});
});

function facetResponse(field: string, values: Array<string>): Record<string, unknown> {
	const counts = values.map((value) => {
		return { value, count: 1 };
	});

	return { ...response, hits: [], facet_counts: [{ field_name: field, counts }] };
}

describe("facetedSearch", () => {
	test("counts facets in `or` mode with a selection without their own selection, in the same request", async () => {
		const { fetch, calls } = createFakeFetch([
			json({
				results: [
					{
						...response,
						facet_counts: [
							{ field_name: "tags", counts: [{ value: "city", count: 1 }] },
							{ field_name: "year", counts: [{ value: "1900", count: 1 }] },
						],
					},
					facetResponse("tags", ["city", "river"]),
				],
			}),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.facetedSearch(collection, "places", {
			q: "danube",
			queryBy: ["title"],
			filterBy: (f) => f.eq("title", "Vienna"),
			facets: {
				tags: { mode: "or", selected: ["city"], sort: "alpha" },
				year: { mode: "and", selected: [1900] },
			},
			perPage: 5,
		});

		expect(calls).toHaveLength(1);
		expect(JSON.parse(calls[0]!.body!)).toMatchObject({
			searches: [
				{
					q: "danube",
					filter_by: "(title:=`Vienna` && tags:=[`city`] && year:=1900)",
					facet_by: "tags(sort_by:_alpha:asc),year",
					per_page: 5,
				},
				{
					q: "danube",
					/** Without the selection of `tags`, but with that of `year`. */
					filter_by: "(title:=`Vienna` && year:=1900)",
					facet_by: "tags(sort_by:_alpha:asc)",
					per_page: 0,
				},
			],
		});
		expect(result.hits[0]?.document).toStrictEqual(document);
		expect(result.facets).toStrictEqual({
			tags: [
				{ value: "city", count: 1 },
				{ value: "river", count: 1 },
			],
			year: [{ value: "1900", count: 1 }],
		});
	});

	test("needs a single search without facets in `or` mode with a selection", async () => {
		const { fetch, calls } = createFakeFetch([json({ results: [facetResponse("tags", ["city"])] })]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		await client.facetedSearch(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facets: { tags: { mode: "or" }, year: { ranges: { old: { lt: 1900 }, new: { gte: 1900 } } } },
		});

		const { searches } = JSON.parse(calls[0]!.body!) as { searches: Array<Record<string, unknown>> };
		expect(searches).toHaveLength(1);
		expect(searches[0]).not.toHaveProperty("filter_by");
		expect(searches[0]!.facet_by).toBe("tags,year(old:[, 1900], new:[1900, ])");
	});
});

describe("groupedSearch", () => {
	test("groups the hits by the values of the fields", async () => {
		const { fetch, calls } = createFakeFetch([
			json({
				found: 2,
				found_docs: 3,
				out_of: 3,
				page: 1,
				grouped_hits: [
					{ group_key: [1900], found: 2, hits: [{ document, highlight: {} }] },
					{ group_key: [], found: 1, hits: [{ document: { ...document, year: undefined }, highlight: {} }] },
				],
				facet_counts: [],
			}),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.groupedSearch(collection, "places", {
			q: "*",
			queryBy: ["title"],
			groupBy: ["year"],
			groupLimit: 1,
		});

		expect(calls[0]!.url.searchParams.get("group_by")).toBe("year");
		expect(calls[0]!.url.searchParams.get("group_limit")).toBe("1");
		expect(result.found).toBe(2);
		expect(result.foundDocuments).toBe(3);
		expect(result.groups.map(({ key, found }) => [key, found])).toStrictEqual([
			[[1900], 2],
			[[], 1],
		]);
		expect(result.groups[0]?.hits[0]?.document).toStrictEqual(document);
	});

	test("rejects group limits that Typesense rejects", async () => {
		const { fetch } = createFakeFetch([]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const reason: unknown = await client
			.groupedSearch(collection, "places", { q: "*", queryBy: ["title"], groupBy: ["year"], groupLimit: 100 })
			.catch((error: unknown) => error);

		expect(reason).toBeInstanceOf(TypeError);
	});
});

describe("facetedSearch with selected values outside the most frequent ones", () => {
	test("counts them by their own searches, after the others", async () => {
		const { fetch, calls } = createFakeFetch([
			json({ results: [facetResponse("tags", ["city"]), facetResponse("tags", ["art", "city"])] }),
			json({ results: [{ ...response, found: 3, hits: [] }] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.facetedSearch(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facets: { tags: { mode: "or", selected: ["city", "zoo"] }, year: { mode: "and", selected: [1900] } },
		});

		expect(calls).toHaveLength(2);
		expect(JSON.parse(calls[1]!.body!)).toMatchObject({
			searches: [{ filter_by: "(year:=1900 && tags:=`zoo`)", per_page: 0 }],
		});
		expect(result.facets.tags).toStrictEqual([
			{ value: "art", count: 1 },
			{ value: "city", count: 1 },
			{ value: "zoo", count: 3 },
		]);
	});

	test("needs no further request when they are all counted", async () => {
		const { fetch, calls } = createFakeFetch([
			json({ results: [facetResponse("tags", ["city"]), facetResponse("tags", ["art", "city"])] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		await client.facetedSearch(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facets: { tags: { mode: "or", selected: ["city"] } },
		});

		expect(calls).toHaveLength(1);
	});
});

describe("getDocument", () => {
	test("searches by id, so that the search api key is enough", async () => {
		const { fetch, calls } = createFakeFetch([
			json({ ...response, hits: [{ document }] }),
			json({ ...response, found: 0, hits: [] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const found = await client.getDocument(collection, "places", "1");
		const missing = await client.getDocument(collection, "places", "a,b");

		expect(found).toStrictEqual(document);
		expect(missing).toBeNull();
		expect(calls[0]!.url.searchParams.get("filter_by")).toBe("id:=`1`");
		expect(calls[1]!.url.searchParams.get("filter_by")).toBe("id:=`a,b`");
		expect(calls[0]!.url.searchParams.get("per_page")).toBe("1");
	});
});

describe("facetedSearch with a facet query", () => {
	test("does not count selected values that don't match the facet query", async () => {
		const { fetch, calls } = createFakeFetch([
			json({ results: [facetResponse("tags", []), facetResponse("tags", ["civic"])] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.facetedSearch(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facets: { tags: { mode: "or", selected: ["art"] } },
			facetQuery: { field: "tags", prefix: "ci" },
		});

		expect(result.facets.tags.map(({ value, count }) => [value, count])).toStrictEqual([["civic", 1]]);
		expect(calls).toHaveLength(1);
	});

	test("queries the facet in the search that counts it", async () => {
		const { fetch, calls } = createFakeFetch([
			json({ results: [facetResponse("tags", ["city"]), facetResponse("tags", ["city"])] }),
			json({ results: [facetResponse("tags", ["city"])] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		/** Counted by its own search, without its own selection. */
		await client.facetedSearch(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facets: { tags: { mode: "or", selected: ["city"] } },
			facetQuery: { field: "tags", prefix: "ci" },
		});
		/** Counted by the main search. */
		await client.facetedSearch(collection, "places", {
			q: "*",
			queryBy: ["title"],
			facets: { tags: { mode: "or" } },
			facetQuery: { field: "tags", prefix: "ci" },
		});

		const first = JSON.parse(calls[0]!.body!) as { searches: Array<Record<string, unknown>> };
		const second = JSON.parse(calls[1]!.body!) as { searches: Array<Record<string, unknown>> };
		expect(first.searches.map((search) => search.facet_query)).toStrictEqual([undefined, "tags:ci"]);
		expect(second.searches.map((search) => search.facet_query)).toStrictEqual(["tags:ci"]);
	});
});

describe("search options", () => {
	test("aborts searches with the signal, also those of a faceted search", async () => {
		const { fetch } = createFakeFetch([json(response), json({ results: [response] })]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });
		const controller = new AbortController();
		controller.abort();

		const searched: unknown = await client
			.search(collection, "places", { q: "*", queryBy: ["title"] }, { signal: controller.signal })
			.catch((error: unknown) => error);
		const faceted: unknown = await client
			.facetedSearch(
				collection,
				"places",
				{ q: "*", queryBy: ["title"], facets: { tags: { mode: "or" } } },
				{ signal: controller.signal },
			)
			.catch((error: unknown) => error);

		for (const reason of [searched, faceted]) {
			expect(reason).toBeInstanceOf(AbortError);
		}
	});
});

describe("unionSearch", () => {
	const people = defineCollection({
		documentSchema: v.object({ id: v.string(), name: v.string(), born: v.optional(v.pipe(v.number(), v.integer())) }),
		fields: { name: {}, born: { type: "int32" } },
	});
	const places = defineCollection({
		documentSchema: v.object({ id: v.string(), title: v.string(), year: v.optional(v.number()) }),
		fields: { title: {}, year: {} },
	});

	test("ranks the hits of several searches together, and parses each with its collection", async () => {
		const { fetch, calls } = createFakeFetch([
			json({
				found: 2,
				out_of: 5,
				page: 2,
				hits: [
					{ document: { id: "p1", name: "Ada" }, search_index: 1 },
					{ document, highlight: { title: { snippet: `${start}Vienna${end}` } }, search_index: 0 },
				],
			}),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.unionSearch(
			[
				defineSearch(collection, "places", { q: "vienna", queryBy: ["title"], highlightFields: ["title"] }),
				defineSearch(people, "people", { q: "vienna", queryBy: ["name"] }),
			],
			{ page: 2, perPage: 10 },
		);

		expect(Object.fromEntries(calls[0]!.url.searchParams)).toStrictEqual({ page: "2", per_page: "10" });
		const body = JSON.parse(calls[0]!.body!) as { union: boolean; searches: Array<Record<string, unknown>> };
		expect(body.union).toBe(true);
		expect(body.searches.map((search) => search.collection)).toStrictEqual(["places", "people"]);
		expect(result).toMatchObject({ found: 2, outOf: 5, page: 2 });
		expect(result.hits.map((hit) => [hit.searchIndex, hit.document.id])).toStrictEqual([
			[1, "p1"],
			[0, "1"],
		]);
		expect(result.hits[1]!.highlights).toStrictEqual({ title: [{ text: "Vienna", isMatch: true }] });
	});

	test("rejects sorting by fields of different types, which Typesense would reject", async () => {
		const { fetch, calls } = createFakeFetch([]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const reason: unknown = await client
			.unionSearch([
				defineSearch(people, "people", { q: "*", queryBy: ["name"], sortBy: [{ field: "born", order: "asc" }] }),
				defineSearch(places, "places", { q: "*", queryBy: ["title"], sortBy: [{ field: "year", order: "asc" }] }),
			])
			.catch((error: unknown) => error);

		expect(reason).toBeInstanceOf(TypeError);
		expect((reason as Error).message).toContain("born (int32)");
		expect((reason as Error).message).toContain("year (float)");
		expect(calls).toHaveLength(0);
	});

	test("rejects mixing the query `*` with others, and pages of searches, which Typesense would ignore", async () => {
		const { fetch, calls } = createFakeFetch([]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const mixed: unknown = await client
			.unionSearch([
				defineSearch(people, "people", { q: "*", queryBy: ["name"] }),
				defineSearch(places, "places", { q: "vienna", queryBy: ["title"] }),
			])
			.catch((error: unknown) => error);
		const paged: unknown = await client
			.unionSearch([defineSearch(people, "people", { q: "*", queryBy: ["name"], perPage: 5 })])
			.catch((error: unknown) => error);

		for (const reason of [mixed, paged]) {
			expect(reason).toBeInstanceOf(TypeError);
		}
		expect(calls).toHaveLength(0);
	});

	test("throws a `CollectionNotFoundError` for the error that Typesense responds with with 200", async () => {
		const { fetch } = createFakeFetch([json({ code: 404, error: "`people` collection not found." })]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const reason: unknown = await client
			.unionSearch([
				defineSearch(places, "places", { q: "*", queryBy: ["title"] }),
				defineSearch(people, "people", { q: "*", queryBy: ["name"] }),
			])
			.catch((error: unknown) => error);

		expect(reason).toBeInstanceOf(CollectionNotFoundError);
		expect((reason as Error).message).toContain('"people"');
	});
});

describe("highlights and ranking", () => {
	test("highlights fields in full, and sends the ranking options", async () => {
		const { fetch, calls } = createFakeFetch([
			json({
				...response,
				hits: [
					{
						document,
						highlight: {
							title: { snippet: `${start}Vienna${end} by`, value: `${start}Vienna${end} by the Danube` },
							tags: [{ snippet: "city", value: "city" }, { snippet: "river" }],
						},
					},
				],
			}),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.search(collection, "places", {
			q: "vienna",
			queryBy: ["title", "tags"],
			highlightFields: [{ field: "title", full: true }, "tags"],
			highlightAffixWords: 2,
			prioritizeTokenPosition: true,
			textMatchType: "max_weight",
			dropTokensThreshold: 0,
		});

		expect(calls[0]!.url.searchParams.get("highlight_fields")).toBe("title,tags");
		expect(calls[0]!.url.searchParams.get("highlight_full_fields")).toBe("title");
		expect(calls[0]!.url.searchParams.get("highlight_affix_num_tokens")).toBe("2");
		expect(calls[0]!.url.searchParams.get("prioritize_token_position")).toBe("true");
		expect(calls[0]!.url.searchParams.get("text_match_type")).toBe("max_weight");
		expect(calls[0]!.url.searchParams.get("drop_tokens_threshold")).toBe("0");
		expect(result.hits[0]!.highlights).toStrictEqual({
			title: [
				{ text: "Vienna", isMatch: true },
				{ text: " by the Danube", isMatch: false },
			],
			tags: [[{ text: "city", isMatch: false }], [{ text: "river", isMatch: false }]],
		});
	});

	test("counts facets with the options that decide which documents match", async () => {
		const { fetch, calls } = createFakeFetch([
			json({ results: [facetResponse("tags", ["city"]), facetResponse("tags", ["city"])] }),
		]);
		const client = createTypesenseSearchClient({ url: "http://typesense", apiKey: "key", fetch });

		await client.facetedSearch(collection, "places", {
			q: "vienna danube",
			queryBy: ["title"],
			dropTokensThreshold: 0,
			prioritizeTokenPosition: true,
			facets: { tags: { mode: "or", selected: ["city"] } },
		});

		const body = JSON.parse(calls[0]!.body!) as { searches: Array<Record<string, unknown>> };
		expect(body.searches.map((search) => search.drop_tokens_threshold)).toStrictEqual([0, 0]);
		/** Only ranks, so the counts don't need it. */
		expect(body.searches.map((search) => search.prioritize_token_position)).toStrictEqual([true, undefined]);
	});
});
