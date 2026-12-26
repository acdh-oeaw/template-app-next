import { defineCollection, type DocumentInputOf } from "@acdh-oeaw/typesense-lib";
import * as v from "valibot";

export const documentsCollection = defineCollection({
	/** The app passes the name of its alias instead, which differs between environments. */
	name: "documents",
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
