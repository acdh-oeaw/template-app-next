import { describe, expect, test } from "bun:test";

import { getPackageName, getPatchedPaths, getPatchPath, isExcluded, workflowPath } from "#/configs/feature-patches.ts";
import { type Feature, features, type OptInFeature } from "#/configs/features.ts";
import packageJson from "#/package.json";

/** Apps can keep the patches, but don't maintain them. */
// oxlint-disable-next-line node/no-process-env -- set by GitHub Actions, not configuration of the app.
const isTemplate = process.env.GITHUB_REPOSITORY === "acdh-oeaw/template-app-next";

const installed = new Set([...Object.keys(packageJson.dependencies), ...Object.keys(packageJson.devDependencies)]);

const entries = Object.entries(features) as Array<[string, Feature]>;
const optIn = entries.filter((entry): entry is [string, OptInFeature] => entry[1].kind === "opt-in");

interface Workflow {
	jobs: Record<string, { strategy?: { matrix?: { feature?: string } } }>;
}

/** The features that the expression of the matrix lists for the template, which come before those for apps. */
async function getMatrix(job: string): Promise<Array<string>> {
	const workflow = Bun.YAML.parse(await Bun.file(workflowPath).text()) as Workflow;
	const names = /'(?<names>\[[^\]]*\])'/.exec(workflow.jobs[job]?.strategy?.matrix?.feature ?? "")?.groups?.names;

	return JSON.parse(names ?? "[]") as Array<string>;
}

describe.skipIf(!isTemplate)("opt-in features", () => {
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

	/** When the patch of a feature is applied, it is an opt-out feature, which the matrix still lists. */
	test.each(["check", "e2e"])("the `%s` job runs once without and once with each of them", async (job) => {
		const [first, ...rest] = await getMatrix(job);

		expect(first).toBe("none");
		expect(rest.filter((name) => !Object.hasOwn(features, name))).toStrictEqual([]);
		expect(optIn.map(([name]) => name).filter((name) => !rest.includes(name))).toStrictEqual([]);
	});
});
