import { createTypesenseIndexClient } from "@acdh-oeaw/typesense-lib";

import { createServerEnv } from "#/lib/env/parse.ts";
import { deleteIndex } from "#/services/search/delete-index.ts";

/** `lib/env/server.ts` imports `server-only`, which throws outside of Next.js. */
const env = createServerEnv();

if (env.TYPESENSE_INDEX_API_KEY == null) {
	throw new Error("Missing `TYPESENSE_INDEX_API_KEY`.");
}

const collections = await deleteIndex(env.TYPESENSE_COLLECTION, {
	client: createTypesenseIndexClient({ url: env.TYPESENSE_URL, apiKey: env.TYPESENSE_INDEX_API_KEY }),
});

console.log(`Deleted ${String(collections.length)} collections.`);
