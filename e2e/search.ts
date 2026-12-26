import { env } from "#/e2e/env.ts";
import type { SearchDocument } from "#/services/search/collection.ts";

/** An alias of its own, so that the tests don't replace the documents of local development. */
export const searchCollection = `${env.TYPESENSE_COLLECTION}-e2e`;

/** More than fit on one page of results. */
export const bridgeCount = 25;

export const searchDocuments: Array<SearchDocument> = [
	{ id: "vienna", title: "Vienna", body: "The capital of Austria." },
	...Array.from({ length: bridgeCount }, (_, index) => {
		return {
			id: `bridge-${String(index + 1)}`,
			title: `Bridge ${String(index + 1)}`,
			body: "A bridge over the Danube.",
		};
	}),
];
