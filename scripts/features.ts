import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

import { $ } from "bun";

import {
	excludedPaths,
	fillTranslations,
	getMatrix,
	getMessages,
	getPackageName,
	getPatchPath,
	setMatrix,
	workflowPath,
} from "#/configs/feature-patches.ts";
import { type Feature, features, type OptInFeature } from "#/configs/features.ts";
import { fromRoot } from "#/configs/paths.ts";
import template from "#/configs/template.json";
import { extractorConfig } from "#/lib/i18n/extractor-config.ts";

const usage = `Usage: bun run feature <command> <name>

  apply <name>      Add an opt-in feature to the app: applies its patch, installs its dependencies, and deletes the
                    patch. --exact fails instead of merging when the patch does not apply cleanly.
  edit <name>       Apply the patch of an opt-in feature to change it, keeping the patch.
  save <name>       Write the changes back to the patch, and revert them.
  ci-env            Print the variables of the \`e2e\` job in \`.github/workflows/validate.yaml\`, for \`$GITHUB_ENV\`.

After resolving the conflicts of a patch, run \`apply\` or \`edit\` again with --continue.`;

const templateUrl = template.repository;

/** Independent of the git config of the user, like `diff.mnemonicPrefix`. */
const diffOptions = ["--binary", "--no-color", "--no-ext-diff", "--src-prefix=a/", "--dst-prefix=b/"];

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

async function applyExact(name: string): Promise<void> {
	const result = await $`git apply --index ${getPatchPath(name)}`.nothrow();

	if (result.exitCode !== 0) {
		throw new FeatureError("The patch does not apply cleanly. Update it with `bun run feature edit`.");
	}
}

/** `unapplied` when git changed nothing, like when the repository does not have the files that the patch was made from. */
type MergeResult = "applied" | "conflicts" | "unapplied";

async function mergePatch(path: string): Promise<MergeResult> {
	const result = await $`git apply --index --3way ${path}`.nothrow();

	if (result.exitCode === 0) {
		return "applied";
	}

	return (await $`git ls-files --unmerged`.text()).trim() === "" ? "unapplied" : "conflicts";
}

/**
 * Merging needs the files that the patch was made from, which an app only has from the version of the template that it
 * was created from. Fetches the current template, where the patch applies exactly, and makes the patch from its files.
 */
async function mergePatchWithTemplate(name: string): Promise<MergeResult> {
	console.log(`Fetching ${templateUrl}, to merge the patch.`);

	const directory = await mkdtemp(join(tmpdir(), "feature-"));
	const index = join(directory, "index");
	const patchPath = join(directory, "feature.patch");

	try {
		if ((await $`git fetch --quiet --no-tags ${templateUrl} main`.nothrow()).exitCode !== 0) {
			throw new FeatureError(`The patch was not applied, because fetching ${templateUrl} failed.`);
		}

		const base = (await $`git rev-parse FETCH_HEAD`.text()).trim();
		await $`GIT_INDEX_FILE=${index} git read-tree ${base}`;

		if ((await $`GIT_INDEX_FILE=${index} git apply --cached ${getPatchPath(name)}`.nothrow()).exitCode !== 0) {
			throw new FeatureError(
				`The patch was not applied, because it is not the current one of the template. Copy \`features/${name}.patch\` from ${templateUrl} again.`,
			);
		}

		const tree = (await $`GIT_INDEX_FILE=${index} git write-tree`.text()).trim();
		await writeFile(patchPath, await $`git diff ${diffOptions} --full-index ${base} ${tree}`.text());

		return await mergePatch(patchPath);
	} finally {
		await rm(directory, { recursive: true });
	}
}

async function applyMerging(name: string): Promise<void> {
	let result = await mergePatch(getPatchPath(name));

	if (result === "unapplied") {
		result = await mergePatchWithTemplate(name);
	}

	switch (result) {
		case "applied": {
			return;
		}
		case "conflicts": {
			throw new FeatureError("Resolve the conflicts, then run the command again with --continue.");
		}
		case "unapplied": {
			throw new FeatureError("The patch could not be merged, and nothing was changed. See the errors of git above.");
		}
	}
}

/** The patch turns the feature into an opt-out feature, so `--continue` would otherwise only install dependencies. */
function assertPatchIsApplied(name: string): void {
	const available: Record<string, Feature> = features;

	if (available[name]?.kind !== "opt-out") {
		throw new FeatureError("The patch is not applied. Run the command again without --continue.");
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
	await addTranslations(feature);
}

function getMessagesPath(language: string): string {
	return fromRoot(`messages/${language}.po`);
}

/** Apps can have other languages than the template, so it skips languages without messages. */
async function addTranslations(feature: OptInFeature): Promise<void> {
	for (const [language, translations] of Object.entries(feature.translations ?? {})) {
		const path = getMessagesPath(language);

		if (await Bun.file(path).exists()) {
			await writeFile(path, fillTranslations(await readFile(path, "utf-8"), translations));
		}
	}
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

	if (options.isContinue) {
		assertPatchIsApplied(name);
	} else {
		await assertCleanWorkingTree();
		await (options.isExact ? applyExact(name) : applyMerging(name));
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

	if (options.isContinue) {
		assertPatchIsApplied(name);
	} else {
		await assertCleanWorkingTree();
		/** A new feature has no patch yet, until it is saved. */
		if (await Bun.file(getPatchPath(name)).exists()) {
			await applyMerging(name);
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
	const listedNames = listed.map((dependency) => getPackageName(dependency));
	const missing = added.filter((name) => !listedNames.includes(name));
	const unused = listedNames.filter((name) => !added.includes(name));

	return [
		...(missing.length > 0 ? [`- add ${missing.join(", ")} to \`${field}\``] : []),
		...(unused.length > 0 ? [`- remove ${unused.join(", ")} from \`${field}\``] : []),
	];
}

/** Messages of the feature that apps would get without a translation. */
async function getUntranslated(feature: OptInFeature): Promise<Array<string>> {
	const untranslated: Array<string> = [];

	for (const language of extractorConfig.messages.locales) {
		if (language === extractorConfig.messages.sourceLocale) {
			continue;
		}

		const committed = getMessages(await $`git show HEAD:messages/${language}.po`.text());
		const current = getMessages(await readFile(getMessagesPath(language), "utf-8"));

		untranslated.push(
			...current
				.filter((message) => !committed.includes(message) && feature.translations?.[language]?.[message] == null)
				.map((message) => `- add ${JSON.stringify(message)} to \`translations.${language}\``),
		);
	}

	return untranslated;
}

async function save(name: string): Promise<void> {
	const feature = getOptInFeature(name, await getCommittedFeatures());
	const added = await getAddedDependencies();
	await $`bun run i18n:extract`;
	const untranslated = await getUntranslated(feature);
	const exclude = excludedPaths.map((path) => `:(exclude)${path}`);

	/** Clears conflicts that `git apply --3way` left in the index, and makes new files visible to `git diff`. */
	await $`git reset --quiet`;
	await $`git add --intent-to-add -- . ${exclude}`;

	const patch = await $`git diff HEAD ${diffOptions} -- . ${exclude}`.text();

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
		...untranslated,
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
