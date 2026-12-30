import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";

import { fillTranslations, getMessages, getPackageName } from "#/configs/feature-patches.ts";
import { type Feature, features, type OptOutFeature } from "#/configs/features.ts";
import { fromRoot } from "#/configs/paths.ts";
import packageJson from "#/package.json";

const composeFile = fromRoot("docker/compose.yaml");

async function getComposeServices(): Promise<Array<string>> {
	if (!existsSync(composeFile)) {
		return [];
	}

	const compose = Bun.YAML.parse(await Bun.file(composeFile).text()) as { services?: Record<string, unknown> };

	return Object.keys(compose.services ?? {});
}

const installed = new Set([...Object.keys(packageJson.dependencies), ...Object.keys(packageJson.devDependencies)]);

const entries = Object.entries(features) as Array<[string, Feature]>;
const optOut = entries.filter((entry): entry is [string, OptOutFeature] => entry[1].kind === "opt-out");

describe.each(optOut)("opt-out feature %s", (_name, feature) => {
	test("lists paths that exist", () => {
		expect(feature.paths.filter((path) => !existsSync(fromRoot(path)))).toStrictEqual([]);
	});

	test("lists dependencies in `package.json`", () => {
		expect(feature.dependencies.filter((dependency) => !installed.has(dependency))).toStrictEqual([]);
	});

	test("lists services in `docker/compose.yaml`", async () => {
		const services = new Set(await getComposeServices());

		expect(feature.composeServices.filter((service) => !services.has(service))).toStrictEqual([]);
	});
});

test.each([
	["package", "package"],
	["package@^1.0.0", "package"],
	["@scope/package", "@scope/package"],
	["@scope/package@^1.0.0", "@scope/package"],
])("the package name of `%s` is `%s`", (dependency, name) => {
	expect(getPackageName(dependency)).toBe(name);
});

describe("messages of a feature", () => {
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

	test("are read without the header", () => {
		expect(getMessages(po)).toStrictEqual(['Say "hi"', "Home"]);
	});

	test("are translated, except for those that already are", () => {
		expect(fillTranslations(po, { 'Say "hi"': 'Sag "hallo"', Home: "Start" })).toBe(
			po.replace(String.raw`"Say \"hi\""${"\n"}msgstr ""`, String.raw`"Say \"hi\""${"\n"}msgstr "Sag \"hallo\""`),
		);
	});
});
