import "server-only";

import { createCmsImage, createGetContent } from "@acdh-oeaw/cms/next";

import { cms } from "#/lib/cms/server.ts";

/** Only in functions and components with `"use cache"`, which publishing invalidates. */
export const getContent = createGetContent(cms);

export const CmsImage = createCmsImage(cms, getContent);
