"use client";

import { useBlockForm } from "@acdh-oeaw/cms/react";
import type { ReactNode } from "react";

import { figure } from "#/lib/cms/config.ts";

/** Shown in the editor while the form of the block is closed. Styles of the app do not apply in the admin ui. */
export function FigurePreview(): ReactNode {
	const { getMedia, value } = useBlockForm(figure);
	const image = getMedia(value.image);

	if (image == null) {
		return null;
	}

	return (
		// oxlint-disable-next-line next/no-img-element
		<img
			alt=""
			height={image.height}
			src={image.url}
			style={{ blockSize: "auto", maxInlineSize: "100%" }}
			width={image.width}
		/>
	);
}
