import { describe, expect, test } from "bun:test";

import { createRssFeed } from "#/lib/rss/create-rss-feed.ts";

const feed = {
	title: "News",
	description: "About the project",
	language: "en-GB",
	url: "https://example.org/en/news",
	feedUrl: "https://example.org/en/news/feed.xml",
};

const item = {
	title: "Welcome",
	url: "https://example.org/en/news/welcome",
	date: "2027-01-31",
	description: "An example.",
};

describe("createRssFeed", () => {
	test("formats dates as rfc 822, which rss requires", () => {
		expect(createRssFeed({ ...feed, items: [item] })).toContain("<pubDate>Sun, 31 Jan 2027 00:00:00 GMT</pubDate>");
	});

	test("escapes markup, and removes characters that are invalid in xml", () => {
		const xml = createRssFeed({ ...feed, items: [{ ...item, title: '<b>"R&D"</b>\u0000\u000B' }] });

		expect(xml).toContain("<title>&lt;b&gt;&quot;R&amp;D&quot;&lt;/b&gt;</title>");
	});

	test("leaves out an empty description", () => {
		const xml = createRssFeed({ ...feed, description: "Channel", items: [{ ...item, description: "" }] });

		expect(xml.match(/<description>/g)).toHaveLength(1);
	});
});
