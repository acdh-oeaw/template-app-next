import { describe, expect, test } from "bun:test";

import { CollectionNotFoundError } from "#/lib/typesense/errors.ts";
import type { TypesenseSearchClient } from "#/lib/typesense/search-client.ts";
import { searchDocuments } from "#/services/search/search-documents.ts";

const collection = "test";

function createFakeClient(search: () => Promise<unknown>): Pick<TypesenseSearchClient, "search"> {
	return { search: search as TypesenseSearchClient["search"] };
}

describe("searchDocuments", () => {
	test("returns the hits of the page, and the number of pages", async () => {
		const hit = {
			document: { id: "1", title: "Vienna", body: "A city." },
			highlights: { title: [{ text: "Vienna", isMatch: true }] },
			distances: {},
			isCurated: false,
		};
		const client = createFakeClient(() => Promise.resolve({ found: 41, outOf: 50, page: 2, hits: [hit], facets: {} }));

		const result = await searchDocuments({ query: "vienna", page: 2 }, { client, collection });

		expect(result).toStrictEqual({ status: "found", hits: [hit], total: 41, page: 2, pageCount: 3 });
	});

	test("reports a missing collection as not indexed", async () => {
		const error = new CollectionNotFoundError(collection, { cause: null });
		const client = createFakeClient(() => Promise.reject(error));

		const result = await searchDocuments({ query: "vienna", page: 1 }, { client, collection });

		expect(result).toStrictEqual({ status: "not-indexed" });
	});

	test("throws other errors", async () => {
		const error = new Error("Connection refused");
		const client = createFakeClient(() => Promise.reject(error));

		const reason: unknown = await searchDocuments({ query: "vienna", page: 1 }, { client, collection }).catch(
			(error: unknown) => error,
		);

		expect(reason).toBe(error);
	});
});
