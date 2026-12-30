import { getExtracted as getTranslations } from "next-intl/server";
import { draftMode } from "next/headers";
import type { ReactNode } from "react";

/** Shown to editors, while the app shows drafts of the cms. */
export async function PreviewNote(): Promise<ReactNode> {
	const { isEnabled } = await draftMode();

	if (!isEnabled) {
		return null;
	}

	const t = await getTranslations();

	return (
		<aside aria-label={t("Preview")} className="sticky inset-be-0 flex flex-wrap gap-4 bg-canvas p-4">
			<p>{t("You are viewing unpublished changes.")}</p>
			{/* Not a `<Link>`, because prefetching it would end the preview. */}
			{/* oxlint-disable-next-line next/no-html-link-for-pages */}
			<a href="/api/cms/preview/exit">{t("Exit preview")}</a>
		</aside>
	);
}
