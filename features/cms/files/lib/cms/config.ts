import { block, collection, createMediaCollection, defineConfig, fields, optional } from "@acdh-oeaw/cms/schema";
import * as v from "valibot";

import type { Locale } from "#/lib/i18n/locales.ts";
import { prefixes } from "#/lib/i18n/routing.ts";

declare module "@acdh-oeaw/cms/schema" {
	interface Register {
		locale: Locale;
	}
}

/** An image in the text, which the editor shows with `lib/cms/figure-preview.tsx`. */
export const figure = block({
	label: "Image",
	fields: { image: fields.image({ label: "Image" }) },
});

/**
 * Also loaded in the browser, by the admin ui, and in the proxy, so it must not import server code, or
 * `lib/navigation/navigation.ts`, which reads root params.
 */
export const config = defineConfig({
	/** Uploads are committed right away, and are served without a deployment, so only publishing deploys. */
	commitMessage({ action, label }) {
		const message = `content: ${action} ${label}`;

		return action === "upload" ? `${message} [skip ci]` : message;
	},
	locales: { "en-GB": { label: "English" }, "de-AT": { label: "Deutsch" } },
	collections: {
		media: createMediaCollection({ translated: true }),
		news: collection({
			label: "News",
			path: "content/news",
			slug: { from: "title" },
			sort: { field: "date", direction: "desc" },
			contentField: "sections",
			fields: {
				date: fields.date({ label: "Date", defaultValue: "today" }),
				image: optional(fields.image({ label: "Image" })),
				sections: fields.blocks({
					label: "Sections",
					blocks: {
						text: block({
							label: "Text",
							fields: {},
							translatedFields: {
								content: fields.richText({
									label: "Content",
									marks: ["bold", "italic", "link"],
									nodes: ["heading", "bulletList", "orderedList", "blockquote", "table"],
									blocks: { figure },
									linkCollections: ["news", "media"],
								}),
							},
						}),
					},
				}),
			},
			translatedFields: { title: fields.text({ label: "Title", validation: [v.minLength(1)] }) },
			preview: ({ id, locale }) => `${prefixes[locale]}/news/${id}`,
		}),
	},
});
