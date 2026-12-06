/**
 * Characters from the private use area, which documents don't contain, rather than html tags like the default `<mark>`,
 * because Typesense does not escape the html in documents.
 */
export const highlightStartTag = "";
export const highlightEndTag = "";

export interface HighlightSegment {
	text: string;
	isMatch: boolean;
}

/** Splits a snippet into the parts that match the query and those that don't, so they render without html. */
export function parseHighlight(snippet: string): Array<HighlightSegment> {
	const segments: Array<HighlightSegment> = [];

	for (const [index, part] of snippet.split(highlightStartTag).entries()) {
		const [match, rest] = index === 0 ? [undefined, part] : splitOnce(part, highlightEndTag);

		if (match != null && match !== "") {
			segments.push({ text: match, isMatch: true });
		}

		if (rest !== "") {
			segments.push({ text: rest, isMatch: false });
		}
	}

	return segments;
}

function splitOnce(value: string, separator: string): [string, string] {
	const index = value.indexOf(separator);

	return index === -1 ? [value, ""] : [value.slice(0, index), value.slice(index + separator.length)];
}
