import { expect, test as setup } from "@playwright/test";

import { env } from "#/e2e/env.ts";
import { searchCollection, searchDocuments } from "#/e2e/search.ts";
import { isTypesenseHealthy } from "#/lib/typesense/admin-client.ts";
import { createTypesenseIndexClient, type TypesenseIndexClient } from "#/lib/typesense/index-client.ts";
import { indexDocuments } from "#/services/search/index-documents.ts";

function getIndexClient(): TypesenseIndexClient {
	if (env.TYPESENSE_INDEX_API_KEY == null) {
		throw new Error("Missing `TYPESENSE_INDEX_API_KEY`.");
	}

	return createTypesenseIndexClient({ url: env.TYPESENSE_URL, apiKey: env.TYPESENSE_INDEX_API_KEY });
}

setup.describe("search", () => {
	setup("index the documents of the search tests", async () => {
		const client = getIndexClient();

		await expect
			.poll(() => isTypesenseHealthy({ url: env.TYPESENSE_URL }), {
				message: `Typesense is not running at ${env.TYPESENSE_URL}. Start it with \`docker compose --env-file .env.local --file docker/compose.yaml up --detach typesense\`.`,
			})
			.toBe(true);

		await indexDocuments(searchDocuments, { client, collection: searchCollection, now: Date.now() });
	});
});
