import { describe, expect, test } from "bun:test";

import * as v from "valibot";

import { defineCollection, FieldSchemaError, getCollectionSchema } from "#/lib/typesense/collection.ts";

const documentSchema = v.object({
	id: v.string(),
	title: v.string(),
	kind: v.picklist(["letter", "postcard"]),
	tags: v.array(v.string()),
	year: v.optional(v.pipe(v.number(), v.integer())),
	rating: v.number(),
	isPublished: v.boolean(),
	location: v.nullish(v.tuple([v.number(), v.number()])),
	meta: v.object({ subtitle: v.string() }),
	persons: v.array(v.object({ name: v.string(), hobbies: v.array(v.string()), age: v.number() })),
	/** Stored, but not indexed, so its schema can be anything. */
	thumbnail: v.union([v.string(), v.null()]),
});

const collection = defineCollection({
	documentSchema,
	fields: {
		title: { sort: true, locale: "de" },
		kind: { facet: true },
		tags: { facet: true },
		year: { type: "int32" },
		rating: { sort: false },
		isPublished: {},
		location: {},
		"meta.subtitle": {},
		"persons.name": { facet: true },
		"persons.hobbies": {},
		"persons.age": {},
	},
	defaultSortingField: "isPublished",
	tokenSeparators: ["-"],
	synonymSets: ["places"],
	metadata: { description: "Letters" },
});

describe("getCollectionSchema", () => {
	test("derives the type of each field from the document schema", () => {
		expect(getCollectionSchema("letters_1", collection)).toStrictEqual({
			name: "letters_1",
			fields: [
				{ name: "title", type: "string", sort: true, locale: "de" },
				{ name: "kind", type: "string", facet: true },
				{ name: "tags", type: "string[]", facet: true },
				{ name: "year", type: "int32", optional: true },
				{ name: "rating", type: "float", sort: false },
				{ name: "isPublished", type: "bool" },
				{ name: "location", type: "geopoint", optional: true },
				{ name: "meta.subtitle", type: "string" },
				/** Optional, because Typesense rejects documents with an empty array otherwise. */
				{ name: "persons.name", type: "string[]", optional: true, facet: true },
				{ name: "persons.hobbies", type: "string[]", optional: true },
				{ name: "persons.age", type: "float[]", optional: true },
			],
			enable_nested_fields: true,
			default_sorting_field: "isPublished",
			token_separators: ["-"],
			symbols_to_index: undefined,
			synonym_sets: ["places"],
			metadata: { description: "Letters" },
		});
	});

	test("uses `int64` for integers, and doesn't index nested fields without nested paths", () => {
		const flat = defineCollection({
			documentSchema: v.object({ id: v.string(), year: v.pipe(v.number(), v.integer()) }),
			fields: { year: {} },
		});

		expect(getCollectionSchema("flat", flat)).toMatchObject({ fields: [{ name: "year", type: "int64" }] });
		expect(getCollectionSchema("flat", flat)).not.toHaveProperty("enable_nested_fields");
	});

	test("rejects fields with a schema that Typesense cannot index", () => {
		expect(() =>
			defineCollection({
				documentSchema: v.object({ id: v.string(), value: v.union([v.string(), v.number()]) }),
				// @ts-expect-error -- also rejected by the types
				fields: { value: {} },
			}),
		).toThrow(FieldSchemaError);
	});
});

describe("field lists", () => {
	test("lists the fields of each kind", () => {
		expect(collection.queryFields).toStrictEqual([
			"title",
			"kind",
			"tags",
			"meta.subtitle",
			"persons.name",
			"persons.hobbies",
		]);
		expect(collection.facetFields).toStrictEqual(["kind", "tags", "persons.name"]);
		/** Not strings without `sort`, numbers with `sort: false`, or fields in arrays. */
		expect(collection.sortFields).toStrictEqual(["title", "year", "isPublished"]);
		expect(collection.filterFields).not.toContain("location");
	});
});
