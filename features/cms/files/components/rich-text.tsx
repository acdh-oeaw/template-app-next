import { RichText as CmsRichText } from "@acdh-oeaw/cms/components/rich-text";
import type { RichTextDocument } from "@acdh-oeaw/cms/schema";
import { getLocale } from "next-intl/server";
import type { ReactNode } from "react";

import { CmsImage, getContent } from "#/lib/cms/content.ts";

interface RichTextProps {
	value: RichTextDocument;
}

/** Only in components with `"use cache"`, like everything that reads content. */
export async function RichText(props: Readonly<RichTextProps>): Promise<ReactNode> {
	const { value } = props;

	const content = await getContent({ locale: await getLocale() });

	return <CmsRichText blocks={{ figure: Figure }} value={await content.resolveLinks(value)} />;
}

interface FigureProps {
	image: string;
}

/** With the caption and credit of the image in the media library. */
export async function Figure(props: Readonly<FigureProps>): Promise<ReactNode> {
	const { image } = props;

	const locale = await getLocale();
	const content = await getContent({ locale });
	const media = await content.entry("media", image);
	const { caption, credit } = media?.isTranslated === true ? media.data : {};

	return (
		<figure>
			<CmsImage id={image} locale={locale} />
			{caption != null || credit != null ? (
				<figcaption>
					{caption} {credit != null ? <small>{credit}</small> : null}
				</figcaption>
			) : null}
		</figure>
	);
}
