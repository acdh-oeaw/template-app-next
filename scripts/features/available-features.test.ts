import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import * as v from "valibot";

import { fromRoot } from "#/configs/paths.ts";
import packageJson from "#/package.json";
import {
	featureSchema,
	getPackageName,
	getPatchedPaths,
	isExcluded,
	templateSchema,
} from "#/scripts/features/feature.ts";
import { render } from "#/scripts/features/render.ts";

/** Apps don't maintain the features that they can add. */
// oxlint-disable-next-line node/no-process-env -- set by GitHub Actions, not configuration of the app.
const isTemplate = process.env.GITHUB_REPOSITORY === "acdh-oeaw/template-app-next";

const directory = fromRoot("features");
const names = isTemplate ? readdirSync(directory) : [];
const { features: added } = v.parse(templateSchema, await Bun.file(fromRoot("configs/template.json")).json());

interface Workflow {
	jobs: Record<string, { strategy?: { matrix?: { feature?: string } } }>;
}

/** The features that the expression of the matrix lists for the template, which come before those for apps. */
async function getMatrix(job: string): Promise<Array<string>> {
	const workflow = Bun.YAML.parse(await Bun.file(fromRoot(".github/workflows/validate.yaml")).text()) as Workflow;
	const matrix = /'(?<names>\[[^\]]*\])'/.exec(workflow.jobs[job]?.strategy?.matrix?.feature ?? "")?.groups?.names;

	return JSON.parse(matrix ?? "[]") as Array<string>;
}

/** A feature can consist of new files only. */
async function readPatch(name: string): Promise<string> {
	const path = join(directory, name, "changes.patch");

	return existsSync(path) ? await Bun.file(path).text() : "";
}

function isPatchable(path: string): boolean {
	return !isExcluded(path) && existsSync(fromRoot(path));
}

describe.skipIf(!isTemplate)("available features", () => {
	test.each(["check", "e2e"])("the `%s` job runs once without and once with each of them", async (job) => {
		await expect(getMatrix(job)).resolves.toStrictEqual(["none", ...names.toSorted()]);
	});

	/** Ci adds one, which this checks as well, so that the others still have to combine with it. */
	test.skipIf(added.length > 0)("can be added together", async () => {
		await expect(render("HEAD", names)).resolves.toMatch(/^[0-9a-f]{40}$/);
	});

	describe.each(names.filter((name) => !added.includes(name)))("%s", (name) => {
		test("has a valid `feature.json`, with what is not in `package.json` yet", async () => {
			const feature = v.parse(featureSchema, await Bun.file(join(directory, name, "feature.json")).json());
			const installed = { ...packageJson.dependencies, ...packageJson.devDependencies };
			const dependencies = [...feature.dependencies, ...feature.devDependencies].map((dependency) =>
				getPackageName(dependency),
			);

			expect(dependencies.filter((dependency) => Object.hasOwn(installed, dependency))).toStrictEqual([]);
			expect(Object.keys(feature.scripts).filter((script) => Object.hasOwn(packageJson.scripts, script))).toStrictEqual(
				[],
			);
		});

		test("only patches files that exist, and are not generated", async () => {
			const patch = await readPatch(name);

			expect(getPatchedPaths(patch).filter((path) => !isPatchable(path))).toStrictEqual([]);
		});
	});
});
