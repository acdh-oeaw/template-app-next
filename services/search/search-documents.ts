import { CollectionNotFoundError, type CollectionSearch, type SearchHit } from "@acdh-oeaw/typesense-lib";

import type { documentsCollection } from "#/services/search/collection.ts";

const perPage = 20;

interface SearchDocumentsInput {
	query: string;
	/** Starts at 1. */
	page: number;
}

interface SearchDocumentsDependencies {
	collection: Pick<CollectionSearch<typeof documentsCollection>, "search">;
}

export type SearchDocumentsHit = SearchHit<typeof documentsCollection, "body" | "title">;

export type SearchDocumentsResult =
	| { status: "found"; hits: Array<SearchDocumentsHit>; total: number; page: number; pageCount: number }
	/** The collection does not exist yet, like before the first `bun run search:index`. */
	| { status: "not-indexed" };

export async function searchDocuments(
	input: SearchDocumentsInput,
	dependencies: SearchDocumentsDependencies,
): Promise<SearchDocumentsResult> {
	const { collection } = dependencies;

	try {
		const result = await collection.search({
			q: input.query,
			queryBy: ["title", "body"],
			highlightFields: ["title", "body"],
			page: input.page,
			perPage,
		});

		return {
			status: "found",
			hits: result.hits,
			total: result.found,
			page: result.page,
			pageCount: Math.ceil(result.found / perPage),
		};
	} catch (error) {
		if (error instanceof CollectionNotFoundError) {
			return { status: "not-indexed" };
		}

		throw error;
	}
}
