import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

import { $ } from "bun";

import { excludedPaths, getMatrix, getPatchPath, setMatrix, workflowPath } from "#/configs/feature-patches.ts";
import { type Feature, features, type OptInFeature } from "#/configs/features.ts";
import { fromRoot } from "#/configs/paths.ts";

const usage = `Usage: bun run feature <command> <name>

  apply <name>      Add an opt-in feature to the app: applies its patch, installs its dependencies, and deletes the
                    patch. --exact fails instead of merging when the patch does not apply cleanly.
  edit <name>       Apply the patch of an opt-in feature to change it, keeping the patch.
  save <name>       Write the changes back to the patch, and revert them.
  ci-env            Print the variables of the \`e2e\` job in \`.github/workflows/validate.yaml\`, for \`$GITHUB_ENV\`.

After resolving the conflicts of a patch, run \`apply\` or \`edit\` again with --continue.`;

class FeatureError extends Error {
	override readonly name = "FeatureError";
}

$.cwd(fromRoot("."));

function getOptInFeature(name: string | undefined, available: Record<string, Feature> = features): OptInFeature {
	const feature = name != null ? available[name] : undefined;
	const optIn = Object.entries(available).filter(([, feature]) => feature.kind === "opt-in");

	if (feature?.kind !== "opt-in") {
		throw new FeatureError(`Expected the name of an opt-in feature: ${optIn.map(([name]) => name).join(", ")}.`);
	}

	return feature;
}

async function assertCleanWorkingTree(): Promise<void> {
	if ((await $`git status --porcelain`.text()).trim() !== "") {
		throw new FeatureError("Commit or stash your changes first.");
	}
}

async function applyPatch(name: string, mode: "3way" | "exact"): Promise<void> {
	const result = await $`git apply --index ${mode === "3way" ? "--3way" : []} ${getPatchPath(name)}`.nothrow();

	if (result.exitCode !== 0) {
		throw new FeatureError(
			mode === "3way"
				? "Resolve the conflicts, then run the command again with --continue."
				: "The patch does not apply cleanly. Update it with `bun run feature edit`.",
		);
	}
}

/** `bun add` also runs the `prepare` script, which syncs `.env.local` and generates route types. */
async function install(feature: OptInFeature): Promise<void> {
	const scripts = Object.entries(feature.scripts ?? {});
	if (scripts.length > 0) {
		await $`bun pm pkg set ${scripts.map(([name, command]) => `scripts.${name}=${command}`)}`;
		await $`bun fmt package.json`;
	}
	if (feature.dependencies.length > 0) {
		await $`bun add ${feature.dependencies}`;
	}
	if (feature.devDependencies.length > 0) {
		await $`bun add --dev ${feature.devDependencies}`;
	}
	await $`bun run i18n:extract`;
}

async function removeFromMatrix(name: string): Promise<void> {
	const workflow = await readFile(workflowPath, "utf-8");
	const remaining = getMatrix(workflow, "check")
		.slice(1)
		.filter((feature) => feature !== name);

	await writeFile(workflowPath, setMatrix(workflow, remaining));
}

async function apply(name: string, options: { isContinue: boolean; isExact: boolean }): Promise<void> {
	const feature = getOptInFeature(name, await getCommittedFeatures());

	if (!options.isContinue) {
		await assertCleanWorkingTree();
		await applyPatch(name, options.isExact ? "exact" : "3way");
	}

	await install(feature);
	await rm(getPatchPath(name));
	await removeFromMatrix(name);
	await $`git add --all`;

	console.log(`Added ${name}. Do the steps of the feature in \`configs/features.ts\`:`);
	for (const step of feature.steps) {
		console.log(`- ${step}`);
	}
}

async function edit(name: string, options: { isContinue: boolean }): Promise<void> {
	const feature = getOptInFeature(name, await getCommittedFeatures());

	if (!options.isContinue) {
		await assertCleanWorkingTree();
		/** A new feature has no patch yet, until it is saved. */
		if (await Bun.file(getPatchPath(name)).exists()) {
			await applyPatch(name, "3way");
		}
	}

	await install(feature);

	console.log(`Change ${name}, then run \`bun run feature save ${name}\`.`);
}

/** The patch replaces the entry of the feature, so it is read from `HEAD`, also after `--continue`. */
async function getCommittedFeatures(): Promise<Record<string, Feature>> {
	const path = join(tmpdir(), `features-${String(process.pid)}.ts`);
	await writeFile(path, await $`git show HEAD:configs/features.ts`.text());

	try {
		return ((await import(path)) as { features: Record<string, Feature> }).features;
	} finally {
		await rm(path);
	}
}

async function getAddedDependencies(): Promise<{ dependencies: Array<string>; devDependencies: Array<string> }> {
	interface PackageJson {
		dependencies?: Record<string, string>;
		devDependencies?: Record<string, string>;
	}
	const committed = JSON.parse(await $`git show HEAD:package.json`.text()) as PackageJson;
	const current = JSON.parse(await readFile(fromRoot("package.json"), "utf-8")) as PackageJson;

	function added(field: keyof PackageJson): Array<string> {
		return Object.keys(current[field] ?? {}).filter((name) => committed[field]?.[name] == null);
	}

	return { dependencies: added("dependencies"), devDependencies: added("devDependencies") };
}

function formatDifference(field: string, listed: ReadonlyArray<string>, added: ReadonlyArray<string>): Array<string> {
	const missing = added.filter((name) => !listed.includes(name));
	const unused = listed.filter((name) => !added.includes(name));

	return [
		...(missing.length > 0 ? [`- add ${missing.join(", ")} to \`${field}\``] : []),
		...(unused.length > 0 ? [`- remove ${unused.join(", ")} from \`${field}\``] : []),
	];
}

async function save(name: string): Promise<void> {
	const feature = getOptInFeature(name, await getCommittedFeatures());
	const added = await getAddedDependencies();
	const exclude = excludedPaths.map((path) => `:(exclude)${path}`);

	/** Clears conflicts that `git apply --3way` left in the index, and makes new files visible to `git diff`. */
	await $`git reset --quiet`;
	await $`git add --intent-to-add -- . ${exclude}`;

	/** Independent of the git config of the user, like `diff.mnemonicPrefix`. */
	const options = ["--binary", "--no-color", "--no-ext-diff", "--src-prefix=a/", "--dst-prefix=b/"];
	const patch = await $`git diff HEAD ${options} -- . ${exclude}`.text();

	if (patch.trim() === "") {
		throw new FeatureError("There are no changes to save.");
	}

	const patchPath = getPatchPath(name);
	await mkdir(dirname(patchPath), { recursive: true });
	await writeFile(patchPath, patch);

	await $`git apply --reverse ${patchPath}`;
	await $`git reset --quiet`;
	await $`git checkout HEAD -- package.json bun.lock messages/`;
	await $`bun install`;

	console.log(`Saved ${name} to \`features/${name}.patch\`, and reverted its changes.`);

	const differences = [
		...formatDifference("dependencies", feature.dependencies, added.dependencies),
		...formatDifference("devDependencies", feature.devDependencies, added.devDependencies),
	];

	if (differences.length > 0) {
		throw new FeatureError(`Update the entry of ${name} in \`configs/features.ts\`:\n${differences.join("\n")}`);
	}
}

async function printCiEnv(): Promise<void> {
	interface Workflow {
		jobs: { e2e?: { env?: Record<string, string> } };
	}
	const workflow = Bun.YAML.parse(await readFile(workflowPath, "utf-8")) as Workflow;

	for (const [key, value] of Object.entries(workflow.jobs.e2e?.env ?? {})) {
		console.log(`${key}=${value}`);
	}
}

const { positionals, values } = parseArgs({
	allowPositionals: true,
	options: { continue: { type: "boolean", default: false }, exact: { type: "boolean", default: false } },
});

const [command = "", name = ""] = positionals;

try {
	switch (command) {
		case "apply": {
			await apply(name, { isContinue: values.continue, isExact: values.exact });
			break;
		}
		case "edit": {
			await edit(name, { isContinue: values.continue });
			break;
		}
		case "save": {
			await save(name);
			break;
		}
		case "ci-env": {
			await printCiEnv();
			break;
		}
		default: {
			console.error(usage);
			process.exitCode = 1;
		}
	}
} catch (error) {
	if (!(error instanceof FeatureError)) {
		throw error;
	}

	console.error(error.message);
	process.exitCode = 1;
}
