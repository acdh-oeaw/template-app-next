import { useExtracted as useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Link } from "#/components/link.tsx";
import { MainContent } from "#/components/main-content.tsx";
import { href } from "#/lib/navigation/href.ts";

export default function NewsItemNotFoundPage(): ReactNode {
	const t = useTranslations();

	return (
		<MainContent>
			<h1>{t("Page not found")}</h1>
			<p>{t("This news item does not exist, or has not been translated to this language.")}</p>
			<Link href={href({ pathname: "/news" })}>{t("All news")}</Link>
		</MainContent>
	);
}
