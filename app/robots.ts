import type { MetadataRoute } from "next";

import { env as publicEnv } from "#/lib/env/public.ts";
import { env } from "#/lib/env/server.ts";

/** Allows crawling also when indexing is disallowed, so that crawlers see the `x-robots-tag` header. */
export default function robots(): MetadataRoute.Robots {
	return {
		rules: {
			userAgent: "*",
			allow: "/",
		},
		sitemap:
			env.SEARCH_ENGINE_INDEXING === "allowed"
				? new URL("/sitemap.xml", publicEnv.NEXT_PUBLIC_APP_BASE_URL).href
				: undefined,
	};
}
