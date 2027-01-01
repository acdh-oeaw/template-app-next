import { type ContentStorage, createReader } from "@acdh-oeaw/cms";
import { extractText } from "@acdh-oeaw/cms/search";

import { config } from "#/lib/cms/config.ts";
import { locales } from "#/lib/i18n/locales.ts";
import type { SearchDocument } from "#/services/search/collection.ts";

const { fields, translatedFields } = config.collections.news;

/** The published content, with a document for each language that an entry is translated to. */
export async function loadSearchDocuments(storage: ContentStorage): Promise<Array<SearchDocument>> {
	const reader = createReader({ config, storage });

	const documents = await Promise.all(
		locales.map(async (locale) => {
			const news = await reader.withLocale(locale).list("news");

			return news.map(({ id, data }): SearchDocument => {
				return {
					id: `${locale}:news:${id}`,
					locale,
					collection: "news",
					entryId: id,
					title: data.title,
					body: extractText({ ...fields, ...translatedFields }, data, { skip: ["title"] }),
				};
			});
		}),
	);

	return documents.flat();
}
