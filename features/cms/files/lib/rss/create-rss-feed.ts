interface RssItem {
	title: string;
	/** Also identifies the item: feed readers show it as a new one when it changes. */
	url: string;
	/** An iso date, like `2027-01-31`. */
	date: string;
	description: string;
}

interface RssFeed {
	title: string;
	description: string;
	language: string;
	/** The page that lists the items. */
	url: string;
	feedUrl: string;
	items: ReadonlyArray<RssItem>;
}

const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

/** Other characters are invalid in xml, also when they are escaped, like control characters in pasted text. */
const invalidCharacters = /(?![\t\n\r])[\p{Cc}\p{Cs}\p{Noncharacter_Code_Point}]/gu;

function escapeXml(value: string): string {
	return value.replaceAll(invalidCharacters, "").replaceAll(/["&<>]/g, (character) => entities[character]!);
}

/** @see {@link https://www.rssboard.org/rss-specification} */
export function createRssFeed(feed: Readonly<RssFeed>): string {
	const items = feed.items.map((item) => {
		/** An empty description is left out, like for an item that only has images. */
		const description = item.description !== "" ? `<description>${escapeXml(item.description)}</description>` : "";

		return `<item><title>${escapeXml(item.title)}</title><link>${escapeXml(item.url)}</link><guid>${escapeXml(item.url)}</guid><pubDate>${new Date(item.date).toUTCString()}</pubDate>${description}</item>`;
	});

	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
		"<channel>",
		`<title>${escapeXml(feed.title)}</title>`,
		`<link>${escapeXml(feed.url)}</link>`,
		`<description>${escapeXml(feed.description)}</description>`,
		`<language>${escapeXml(feed.language)}</language>`,
		`<atom:link href="${escapeXml(feed.feedUrl)}" rel="self" type="application/rss+xml"/>`,
		...items,
		"</channel>",
		"</rss>",
		"",
	].join("\n");
}
