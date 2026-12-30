import { getExtracted as getTranslations } from "next-intl/server";

import type { Locale } from "#/lib/i18n/locales.ts";
import { type ExternalHref, type Href, href } from "#/lib/navigation/href.ts";

export interface NavigationLink {
	kind: "link";
	href: ExternalHref | Href;
	label: string;
}

export interface NavigationMenu {
	kind: "menu";
	label: string;
	items: Array<NavigationLink>;
}

export type NavigationItem = NavigationLink | NavigationMenu;

/** Async and serializable, so that the items can come from a headless cms instead. */
export async function getMainNavigation(locale: Locale): Promise<Array<NavigationItem>> {
	const t = await getTranslations({ locale });

	return [
		{ kind: "link", href: href({ pathname: "/" }), label: t("Home") },
		{ kind: "link", href: href({ pathname: "/about" }), label: t("About") },
		{ kind: "link", href: href({ pathname: "/contact" }), label: t("Contact") },
		{ kind: "link", href: href({ pathname: "/search" }), label: t("Search") },
		{
			kind: "menu",
			label: t("More"),
			items: [
				{ kind: "link", href: href({ pathname: "/imprint" }), label: t("Imprint") },
				{ kind: "link", href: href({ pathname: "/accessibility" }), label: t("Accessibility statement") },
			],
		},
	];
}
