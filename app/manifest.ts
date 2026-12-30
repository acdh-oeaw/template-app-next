import type { MetadataRoute } from "next";

import { defaultLocale } from "#/lib/i18n/locales.ts";
import { getSiteMetadata } from "#/lib/metadata/site-metadata.ts";
import { href } from "#/lib/navigation/href.ts";
import { getPathname } from "#/lib/navigation/navigation.ts";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
	const meta = await getSiteMetadata(defaultLocale);

	return {
		name: meta.manifest.name,
		short_name: meta.manifest.shortName,
		description: meta.description,
		start_url: getPathname({ locale: defaultLocale, href: href({ pathname: "/" }) }),
		display: "standalone",
		icons: [
			{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
			{ src: "/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
			{ src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
			{ src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
		],
	};
}
