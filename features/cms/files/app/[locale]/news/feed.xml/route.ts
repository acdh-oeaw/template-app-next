import { extractText } from "@acdh-oeaw/cms/search";
import { hasLocale } from "next-intl";
import { getExtracted as getTranslations } from "next-intl/server";
import { cacheLife } from "next/cache";

import { config } from "#/lib/cms/config.ts";
import { getContent } from "#/lib/cms/content.ts";
import { getNewsFeedPathname } from "#/lib/cms/news-feed.ts";
import { env } from "#/lib/env/public.ts";
import type { Locale } from "#/lib/i18n/locales.ts";
import { routing } from "#/lib/i18n/routing.ts";
import { getSiteMetadata } from "#/lib/metadata/site-metadata.ts";
import { href } from "#/lib/navigation/href.ts";
import { getPathname } from "#/lib/navigation/navigation.ts";
import { createExcerpt } from "#/lib/rss/create-excerpt.ts";
import { createRssFeed } from "#/lib/rss/create-rss-feed.ts";

const maxItems = 20;
const maxDescriptionLength = 300;

const { fields, translatedFields } = config.collections.news;

export function generateStaticParams(): Array<{ locale: Locale }> {
	return routing.locales.map((locale) => {
		return { locale };
	});
}

function getUrl(pathname: string): string {
	return new URL(pathname, env.NEXT_PUBLIC_APP_BASE_URL).href;
}

async function createNewsFeed(locale: Locale): Promise<string> {
	"use cache";

	cacheLife("max");

	const t = await getTranslations({ locale });
	const meta = await getSiteMetadata(locale);
	const content = await getContent({ locale });
	const news = await content.list("news");

	return createRssFeed({
		title: `${t("News")} | ${meta.title}`,
		description: meta.description,
		language: locale,
		url: getUrl(getPathname({ locale, href: href({ pathname: "/news" }) })),
		feedUrl: getUrl(getNewsFeedPathname(locale)),
		items: news.slice(0, maxItems).map(({ id, data }) => {
			const text = extractText({ ...fields, ...translatedFields }, data, { skip: ["title"] });

			return {
				title: data.title,
				url: getUrl(getPathname({ locale, href: href({ pathname: "/news/[id]", params: { id } }) })),
				date: data.date,
				description: createExcerpt(text, maxDescriptionLength),
			};
		}),
	});
}

export async function GET(_request: Request, context: RouteContext<"/[locale]/news/feed.xml">): Promise<Response> {
	/** `next/root-params` throws in route handlers, so read the locale from `params`. */
	const { locale } = await context.params;

	if (!hasLocale(routing.locales, locale)) {
		return new Response("Not Found", { status: 404 });
	}

	return new Response(await createNewsFeed(locale), {
		headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
	});
}
