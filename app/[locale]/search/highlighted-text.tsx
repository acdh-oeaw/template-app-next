import { Fragment, type ReactNode } from "react";

import type { HighlightSegment } from "#/lib/typesense/highlight.ts";

interface HighlightedTextProps {
	/** The highlight of a field, which search results leave out when the field does not match. */
	highlight: ReadonlyArray<HighlightSegment> | undefined;
	text: string;
}

/** Marks the parts that match the query, as text, so that html in documents is not rendered. */
export function HighlightedText(props: Readonly<HighlightedTextProps>): ReactNode {
	const { highlight, text } = props;

	if (highlight == null) {
		return text;
	}

	return highlight.map((segment, index) => {
		/** The segments never change order, and have no id. */
		const key = String(index);

		return segment.isMatch ? <mark key={key}>{segment.text}</mark> : <Fragment key={key}>{segment.text}</Fragment>;
	});
}
