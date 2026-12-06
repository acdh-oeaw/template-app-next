import * as v from "valibot";

import { defineCollection, type DocumentInputOf } from "#/lib/typesense/collection.ts";

export const documentsCollection = defineCollection({
	documentSchema: v.object({
		id: v.string(),
		title: v.string(),
		body: v.string(),
	}),
	fields: {
		title: {},
		body: {},
	},
});

export type SearchDocument = DocumentInputOf<typeof documentsCollection>;
