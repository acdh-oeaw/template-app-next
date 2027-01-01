import type { Metadata } from "next";
import { getFormatter, getLocale, getExtracted as getTranslations } from "next-intl/server";
import { cacheLife } from "next/cache";
import type { ReactNode } from "react";

import { Link } from "#/components/link.tsx";
import { MainContent } from "#/components/main-content.tsx";
import { getContent } from "#/lib/cms/content.ts";
import { getNewsFeedPathname } from "#/lib/cms/news-feed.ts";
import { createPageMetadata } from "#/lib/metadata/create-page-metadata.ts";
import { href } from "#/lib/navigation/href.ts";

interface NewsPageProps extends PageProps<"/[locale]/news"> {}

export async function generateMetadata(): Promise<Metadata> {
	const t = await getTranslations();

	return createPageMetadata({
		href: href({ pathname: "/news" }),
		title: t("News"),
		types: { "application/rss+xml": getNewsFeedPathname(await getLocale()) },
	});
}

export default async function NewsPage(_props: Readonly<NewsPageProps>): Promise<ReactNode> {
	const t = await getTranslations();

	return (
		<MainContent>
			<h1>{t("News")}</h1>
			{/* Not `<Link>`, which is for pages: it would prefetch the feed, and navigate to it on the client. */}
			<a href={getNewsFeedPathname(await getLocale())}>{t("RSS feed")}</a>
			<NewsList />
		</MainContent>
	);
}

async function NewsList(): Promise<ReactNode> {
	"use cache";

	cacheLife("max");

	const t = await getTranslations();
	const format = await getFormatter();
	const content = await getContent({ locale: await getLocale() });
	const news = await content.list("news");

	if (news.length === 0) {
		return <p>{t("There are no news yet.")}</p>;
	}

	return (
		<ul>
			{news.map(({ id, data }) => (
				<li key={id}>
					<Link href={href({ pathname: "/news/[id]", params: { id } })}>{data.title}</Link>{" "}
					<time dateTime={data.date}>{format.dateTime(new Date(data.date), { dateStyle: "long" })}</time>
				</li>
			))}
		</ul>
	);
}
