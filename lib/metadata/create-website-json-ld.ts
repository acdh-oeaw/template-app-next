import type { WebSite, WithContext } from "schema-dts";

import { env } from "#/lib/env/public.ts";
import type { Locale } from "#/lib/i18n/locales.ts";
import type { SiteMetadata, SocialMediaKind, SocialMediaLink } from "#/lib/metadata/site-metadata.ts";
import { href } from "#/lib/navigation/href.ts";
import { getPathname } from "#/lib/navigation/navigation.ts";

/** Contact channels and feeds don't identify whom they belong to. */
const excludedSameAsKinds = new Set<SocialMediaKind>(["email", "rss"]);

function getSameAs(links: ReadonlyArray<SocialMediaLink>): Array<string> {
	return links.filter((link) => !excludedSameAsKinds.has(link.kind)).map((link) => link.href);
}

export function createWebSiteJsonLd(meta: SiteMetadata, locale: Locale): WithContext<WebSite> {
	return {
		"@context": "https://schema.org",
		"@type": "WebSite",
		name: meta.title,
		description: meta.description,
		url: new URL(getPathname({ locale, href: href({ pathname: "/" }) }), env.NEXT_PUBLIC_APP_BASE_URL).href,
		inLanguage: locale,
		sameAs: getSameAs(meta.social),
		publisher: {
			"@type": "Organization",
			name: meta.publisher.name,
			sameAs: getSameAs(meta.publisher.social),
		},
	};
}
