import type { Metadata } from "next";
import { getFormatter, getLocale } from "next-intl/server";
import { cacheLife } from "next/cache";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { MainContent } from "#/components/main-content.tsx";
import { Figure, RichText } from "#/components/rich-text.tsx";
import { getContent } from "#/lib/cms/content.ts";
import { getNewsFeedPathname } from "#/lib/cms/news-feed.ts";
import { createPageMetadata } from "#/lib/metadata/create-page-metadata.ts";
import { href } from "#/lib/navigation/href.ts";

interface NewsItemPageProps extends PageProps<"/[locale]/news/[id]"> {}

/** Visitors wait for the content, which is cached, so that a missing or untranslated item has no flash of a fallback. */
export const instant = false;

export async function generateMetadata(props: Readonly<NewsItemPageProps>): Promise<Metadata> {
	"use cache";

	cacheLife("max");

	const { id } = await props.params;

	const locale = await getLocale();
	const content = await getContent({ locale });
	const item = await content.entry("news", id);

	if (item?.isTranslated !== true) {
		notFound();
	}

	return createPageMetadata({
		href: href({ pathname: "/news/[id]", params: { id } }),
		title: item.data.title,
		translations: item.locales,
		types: { "application/rss+xml": getNewsFeedPathname(locale) },
	});
}

export default async function NewsItemPage(props: Readonly<NewsItemPageProps>): Promise<ReactNode> {
	const { id } = await props.params;

	return <NewsItem id={id} />;
}

interface NewsItemProps {
	id: string;
}

async function NewsItem(props: Readonly<NewsItemProps>): Promise<ReactNode> {
	"use cache";

	cacheLife("max");

	const { id } = props;

	const format = await getFormatter();
	const content = await getContent({ locale: await getLocale() });
	const item = await content.entry("news", id);

	if (item?.isTranslated !== true) {
		notFound();
	}

	const { date, image, sections, title } = item.data;

	return (
		<MainContent>
			<h1>{title}</h1>
			<time dateTime={date}>{format.dateTime(new Date(date), { dateStyle: "long" })}</time>
			{image != null ? <Figure image={image} /> : null}
			{sections.map((section) => (
				<RichText key={section.id} value={section.data.content} />
			))}
		</MainContent>
	);
}
