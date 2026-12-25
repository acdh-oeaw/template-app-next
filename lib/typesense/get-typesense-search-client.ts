import "server-only";

import { createTypesenseSearchClient, type TypesenseSearchClient } from "@acdh-oeaw/typesense-lib";

import { env } from "#/lib/env/server.ts";

let client: TypesenseSearchClient | undefined;

/** Created on first use, so that pages don't read the variables at build time. */
export function getTypesenseSearchClient(): TypesenseSearchClient {
	client ??= createTypesenseSearchClient({ url: env.TYPESENSE_URL, apiKey: env.TYPESENSE_SEARCH_API_KEY });

	return client;
}
