import type { Locale } from "#/lib/i18n/locales.ts";
import { prefixes } from "#/lib/i18n/routing.ts";

/** Not created with `href()`, which only knows pages. */
export function getNewsFeedPathname(locale: Locale): string {
	return `${prefixes[locale]}/news/feed.xml`;
}
