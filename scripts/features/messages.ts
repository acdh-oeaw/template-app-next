/** An entry of a `.po` file, except for the header, whose message is empty. Messages are not wrapped. */
const poEntry = /^msgid (?<message>"[^\n]+")\nmsgstr (?<translation>"[^\n]*")$/gm;

/** The translations in a `.po` file, by message in the source language. */
export function getTranslations(po: string): Map<string, string> {
	return new Map(
		Array.from(po.matchAll(poEntry), (match): [string, string] => [
			JSON.parse(match.groups!.message!) as string,
			JSON.parse(match.groups!.translation!) as string,
		]).filter(([message]) => message !== ""),
	);
}

/** Adds translations to a `.po` file, but keeps existing ones. */
export function fillTranslations(po: string, translations: Readonly<Record<string, string>>): string {
	return po.replaceAll(poEntry, (entry, message: string, translation: string) => {
		const added = translations[JSON.parse(message) as string];

		return added != null && translation === '""' ? `msgid ${message}\nmsgstr ${JSON.stringify(added)}` : entry;
	});
}
