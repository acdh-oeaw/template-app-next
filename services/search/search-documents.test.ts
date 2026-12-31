import { describe, expect, test } from "bun:test";

import { CollectionNotFoundError, type CollectionSearch } from "@acdh-oeaw/typesense-lib";

import type { documentsCollection } from "#/services/search/collection.ts";
import { searchDocuments } from "#/services/search/search-documents.ts";

function createFakeCollection(
	search: () => Promise<unknown>,
): Pick<CollectionSearch<typeof documentsCollection>, "search"> {
	/** The type of the results depends on the params of each search. */
	return { search: search as () => Promise<never> };
}

describe("searchDocuments", () => {
	test("returns the hits of the page, and the number of pages", async () => {
		const hit = {
			document: { id: "1", title: "Vienna", body: "A city." },
			highlights: { title: [{ text: "Vienna", isMatch: true }] },
			distances: {},
			isCurated: false,
		};
		const collection = createFakeCollection(() =>
			Promise.resolve({ found: 41, outOf: 50, page: 2, perPage: 20, totalPages: 3, hits: [hit], facets: {} }),
		);

		const result = await searchDocuments({ query: "vienna", page: 2 }, { collection });

		expect(result).toStrictEqual({ status: "found", hits: [hit], total: 41, page: 2, pageCount: 3 });
	});

	test("reports a missing collection as not indexed", async () => {
		const error = new CollectionNotFoundError("test", { cause: null });
		const collection = createFakeCollection(() => Promise.reject(error));

		const result = await searchDocuments({ query: "vienna", page: 1 }, { collection });

		expect(result).toStrictEqual({ status: "not-indexed" });
	});

	test("throws other errors", async () => {
		const error = new Error("Connection refused");
		const collection = createFakeCollection(() => Promise.reject(error));

		const reason: unknown = await searchDocuments({ query: "vienna", page: 1 }, { collection }).catch(
			(error: unknown) => error,
		);

		expect(reason).toBe(error);
	});
});
