import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";

import {
	fillTranslations,
	getMatrix,
	getMessages,
	getPackageName,
	getPatchedPaths,
	getPatchPath,
	isExcluded,
	matrixJobs,
	noFeature,
	workflowPath,
} from "#/configs/feature-patches.ts";
import { type Feature, features, type OptInFeature, type OptOutFeature } from "#/configs/features.ts";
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
const optIn = entries.filter((entry): entry is [string, OptInFeature] => entry[1].kind === "opt-in");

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

describe.each(optIn)("opt-in feature %s", (name, feature) => {
	test("has a patch, which leaves out dependencies and messages", async () => {
		const patch = await Bun.file(getPatchPath(name)).text();

		expect(getPatchedPaths(patch).filter((path) => isExcluded(path))).toStrictEqual([]);
	});

	test("lists dependencies that are not installed yet", () => {
		const dependencies = [...feature.dependencies, ...feature.devDependencies].map((dependency) =>
			getPackageName(dependency),
		);

		expect(dependencies.filter((dependency) => installed.has(dependency))).toStrictEqual([]);
	});

	test("lists scripts that are not in `package.json` yet", () => {
		const scripts = Object.keys({ ...feature.scripts });

		expect(scripts.filter((script) => Object.hasOwn(packageJson.scripts, script))).toStrictEqual([]);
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

/** While editing an opt-in feature, its patch has turned it into an opt-out feature, which the matrix still lists. */
test.each(matrixJobs)("the `%s` job runs once without and once with each opt-in feature", async (job) => {
	const [first, ...rest] = getMatrix(await Bun.file(workflowPath).text(), job);

	expect(first).toBe(noFeature);
	expect(rest.filter((name) => !Object.hasOwn(features, name))).toStrictEqual([]);
	expect(optIn.map(([name]) => name).filter((name) => !rest.includes(name))).toStrictEqual([]);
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
