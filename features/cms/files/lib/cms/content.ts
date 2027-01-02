import "server-only";

import { type ContentQuery, createCmsImage, createGetContent, readContent } from "@acdh-oeaw/cms/next";
import { cacheLife } from "next/cache";

import { cms } from "#/lib/cms/server.ts";

/** Only reads published content, which publishing invalidates. */
async function readCached(query: ContentQuery): Promise<unknown> {
	"use cache";

	cacheLife("max");

	return readContent(cms, query);
}

/** Not in functions with `"use cache"`, which cannot check the session of previews. */
export const getContent = createGetContent(cms, readCached);

export const CmsImage = createCmsImage(cms, getContent);
