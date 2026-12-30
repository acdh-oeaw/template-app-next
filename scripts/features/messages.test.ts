import { expect, test } from "bun:test";

import { fillTranslations, getTranslations } from "#/scripts/features/messages.ts";

const po = String.raw`msgid ""
msgstr ""
"Language: de\n"

msgctxt "a"
msgid "Say \"hi\""
msgstr ""

msgctxt "b"
msgid "Home"
msgstr "Startseite"
`;

test("translations are read without the header", () => {
	expect(Array.from(getTranslations(po))).toStrictEqual([
		['Say "hi"', ""],
		["Home", "Startseite"],
	]);
});

test("messages are translated, except for those that already are", () => {
	expect(fillTranslations(po, { 'Say "hi"': 'Sag "hallo"', Home: "Start" })).toBe(
		po.replace(String.raw`"Say \"hi\""${"\n"}msgstr ""`, String.raw`"Say \"hi\""${"\n"}msgstr "Sag \"hallo\""`),
	);
});
