import { createServerEnv } from "#/lib/env/parse.ts";

/**
 * The variables of the app, validated with its schema, as the server that Playwright starts reads them.
 * `lib/env/server.ts` imports `server-only`, which throws outside of Next.js.
 */
export const env = createServerEnv();
