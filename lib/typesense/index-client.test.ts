import { describe, expect, test } from "bun:test";

import * as v from "valibot";

import { defineCollection } from "#/lib/typesense/collection.ts";
import { CollectionNotFoundError, TypesenseConflictError, TypesenseImportError } from "#/lib/typesense/errors.ts";
import { createFakeFetch, json } from "#/lib/typesense/fake-fetch.ts";
import { createTypesenseIndexClient } from "#/lib/typesense/index-client.ts";

const collection = defineCollection({
	documentSchema: v.object({
		id: v.string(),
		title: v.string(),
		year: v.optional(v.pipe(v.number(), v.integer())),
	}),
	fields: { title: {}, year: { type: "int32" } },
});

function text(lines: Array<unknown>): Response {
	return new Response(lines.map((line) => JSON.stringify(line)).join("\n"));
}

function success(id: string): { success: true; id: string } {
	return { success: true, id };
}

/** An async iterable, like documents that are read from a database. */
function generate(count: number): AsyncIterable<{ id: string; title: string }> {
	const documents = Array.from({ length: count }, (_, index) => {
		return { id: String(index + 1), title: `Document ${String(index + 1)}` };
	});

	return {
		[Symbol.asyncIterator]() {
			const iterator = documents[Symbol.iterator]();

			return { next: () => Promise.resolve(iterator.next()) };
		},
	};
}

describe("collections", () => {
	test("creates a collection from its definition", async () => {
		const { fetch, calls } = createFakeFetch([json({})]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		await client.collections.create("places_1", collection);

		expect(calls[0]!.url.pathname).toBe("/collections");
		expect(JSON.parse(calls[0]!.body!)).toStrictEqual({
			name: "places_1",
			fields: [
				{ name: "title", type: "string" },
				{ name: "year", type: "int32", optional: true },
			],
		});
	});

	test("throws a `TypesenseConflictError` when the collection exists", async () => {
		const { fetch } = createFakeFetch([json({ message: "A collection with name `places_1` already exists." }, 409)]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const reason: unknown = await client.collections.create("places_1", collection).catch((error: unknown) => error);

		expect(reason).toBeInstanceOf(TypesenseConflictError);
	});

	test("returns `null` for a collection or alias that does not exist", async () => {
		const notFound = { message: "Not Found" };
		const { fetch } = createFakeFetch([json(notFound, 404), json(notFound, 404)]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const collectionInfo = await client.collections.retrieve("missing");
		const alias = await client.aliases.retrieve("missing");

		expect(collectionInfo).toBeNull();
		expect(alias).toBeNull();
	});

	test("lists collections with the number of documents", async () => {
		const { fetch } = createFakeFetch([json([{ name: "places_1", num_documents: 3, created_at: 1_700_000_000 }])]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const collections = await client.collections.list();

		expect(collections).toStrictEqual([{ name: "places_1", numDocuments: 3, createdAt: new Date(1_700_000_000_000) }]);
	});
});

describe("documents", () => {
	test("imports documents in batches", async () => {
		const { fetch, calls } = createFakeFetch([
			text([success("1"), success("2")]),
			text([success("3"), success("4")]),
			text([success("5")]),
		]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const result = await client.documents.import(collection, "places_1", generate(5), { batchSize: 2 });

		expect(result).toStrictEqual({ count: 5 });
		expect(calls.map(({ body }) => body?.split("\n"))).toStrictEqual([
			[JSON.stringify({ id: "1", title: "Document 1" }), JSON.stringify({ id: "2", title: "Document 2" })],
			[JSON.stringify({ id: "3", title: "Document 3" }), JSON.stringify({ id: "4", title: "Document 4" })],
			[JSON.stringify({ id: "5", title: "Document 5" })],
		]);
		expect(Object.fromEntries(calls[0]!.url.searchParams)).toStrictEqual({ action: "create", return_id: "true" });
	});

	test("stops after the first batch with failures, and reports them", async () => {
		const failure = { success: false, id: "2", error: "A document with id 2 already exists.", code: 409 };
		const { fetch, calls } = createFakeFetch([text([success("1"), failure]), text([success("3")])]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const reason: unknown = await client.documents
			.import(collection, "places_1", generate(3), { batchSize: 2, action: "upsert" })
			.catch((error: unknown) => error);

		expect(reason).toBeInstanceOf(TypesenseImportError);
		expect((reason as TypesenseImportError).failures).toStrictEqual([{ id: "2", error: failure.error }]);
		expect(calls).toHaveLength(1);
		expect(calls[0]!.url.searchParams.get("action")).toBe("upsert");
	});

	test("throws a `CollectionNotFoundError` when importing into a missing collection", async () => {
		const { fetch } = createFakeFetch([json({ message: "Collection not found" }, 404)]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const reason: unknown = await client.documents
			.import(collection, "missing", generate(1))
			.catch((error: unknown) => error);

		expect(reason).toBeInstanceOf(CollectionNotFoundError);
	});

	test("deletes documents by filter", async () => {
		const { fetch, calls } = createFakeFetch([json({ num_deleted: 2 })]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const count = await client.documents.deleteByFilter(collection, "places_1", (f) => f.range("year", { lte: 1900 }));

		expect(count).toBe(2);
		expect(calls[0]!.method).toBe("DELETE");
		expect(calls[0]!.url.searchParams.get("filter_by")).toBe("year:<=1900");
	});

	test("refuses to delete documents without a filter", async () => {
		const { fetch, calls } = createFakeFetch([]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const reason: unknown = await client.documents
			.deleteByFilter(collection, "places_1", (f) => f.and())
			.catch((error: unknown) => error);

		expect((reason as Error).message).toContain("without a filter");
		expect(calls).toHaveLength(0);
	});

	test("exports validated documents", async () => {
		const { fetch } = createFakeFetch([text([{ id: "1", title: "Vienna", extra: true }])]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const documents = await client.documents.export(collection, "places_1");

		expect(documents).toStrictEqual([{ id: "1", title: "Vienna" }]);
	});

	test("exports only the included fields and the id", async () => {
		const { fetch, calls } = createFakeFetch([text([{ id: "1" }, { id: "2", year: 1900 }])]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		/** Validated without the required `title`, which the documents leave out. */
		const documents = await client.documents.export(collection, "places_1", { includeFields: ["year"] });

		expect(calls[0]!.url.searchParams.get("include_fields")).toBe("id,year");
		expect(documents).toStrictEqual([{ id: "1" }, { id: "2", year: 1900 }]);
	});

	test("exports only ids", async () => {
		const { fetch, calls } = createFakeFetch([text([{ id: "1" }])]);
		const client = createTypesenseIndexClient({ url: "http://typesense", apiKey: "key", fetch });

		const documents = await client.documents.export(collection, "places_1", { includeFields: ["id"] });

		expect(calls[0]!.url.searchParams.get("include_fields")).toBe("id");
		expect(documents).toStrictEqual([{ id: "1" }]);
	});
});
