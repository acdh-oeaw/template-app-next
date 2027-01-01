/** Shortens plain text to at most `maxLength` characters, at the end of a word. */
export function createExcerpt(text: string, maxLength: number): string {
	const value = text.replaceAll(/\s+/g, " ").trim();

	if (value.length <= maxLength) {
		return value;
	}

	const end = value.lastIndexOf(" ", maxLength - 1);

	return `${value.slice(0, end > 0 ? end : maxLength - 1)}…`;
}
