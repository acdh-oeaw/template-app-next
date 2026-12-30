import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

import { $ } from "bun";
import * as v from "valibot";

import { fromRoot } from "#/configs/paths.ts";
import { extractorConfig } from "#/lib/i18n/extractor-config.ts";
import { FeatureError } from "#/scripts/features/errors.ts";
import {
	type Feature,
	featureSchema,
	getAdded,
	getPackageName,
	isExcluded,
	type PackageJson,
	type Template,
	templateSchema,
} from "#/scripts/features/feature.ts";
import { fillTranslations, getTranslations } from "#/scripts/features/messages.ts";
import { getFeatureNames, mergeDifference, render, renderCommit } from "#/scripts/features/render.ts";

const usage = `Usage: bun run feature <command> [name]

  list            List the features that the template offers.
  add <name>      Add a feature: merges its changes, and adds its dependencies, scripts and translations.
  remove <name>   Remove a feature that was added.
  pick <hash>...  Cherry-pick commits of the template, with their changes to the features that were added.

  In the template:

  edit <name>     Add a feature to change it, or create a new one. Merges when its patch does not apply anymore.
  save <name>     Write the changes to \`features/<name>/\`, and revert them.
  ci-env          Print the variables of the \`e2e\` job in \`.github/workflows/validate.yaml\`, for \`$GITHUB_ENV\`.

After resolving conflicts, and adding the files with \`git add\`, run the command again with --continue.`;

const templatePath = fromRoot("configs/template.json");
const workflowPath = fromRoot(".github/workflows/validate.yaml");

$.cwd(fromRoot("."));

async function readJson(path: string): Promise<unknown> {
	return JSON.parse(await readFile(path, "utf-8"));
}

async function writeJson(path: string, value: unknown): Promise<void> {
	await writeFile(path, JSON.stringify(value));
	await $`bun fmt ${path}`.quiet();
}

async function readTemplate(): Promise<Template> {
	return v.parse(templateSchema, await readJson(templatePath));
}

async function readPackageJson(commit?: string): Promise<PackageJson> {
	return (
		commit != null ? await $`git show ${commit}:package.json`.json() : await readJson(fromRoot("package.json"))
	) as PackageJson;
}

/** The commit of the template that the repository is based on, which is its own when it is the template. */
async function getTemplateCommit({ commit, repository }: Template): Promise<string> {
	if (commit == null) {
		return (await $`git rev-parse HEAD`.text()).trim();
	}

	const isAvailable = (await $`git cat-file -e ${`${commit}^{tree}`}`.quiet().nothrow()).exitCode === 0;

	if (!isAvailable && (await $`git fetch --quiet --no-tags ${repository} ${commit}`.nothrow()).exitCode !== 0) {
		throw new FeatureError(`Nothing was changed, because fetching ${commit} from ${repository} failed.`);
	}

	return commit;
}

async function pick(hashes: ReadonlyArray<string>): Promise<void> {
	if (hashes.length === 0) {
		throw new FeatureError("Expected at least one commit of the template.");
	}

	await assertCleanWorkingTree();

	const template = await readTemplate();
	const commits: Array<string> = [];

	for (const hash of hashes) {
		await getTemplateCommit({ ...template, commit: hash });

		const original = (await $`git rev-parse ${`${hash}^{commit}`}`.text()).trim();
		const commit = await renderCommit(original, template.features);

		if (commit == null) {
			console.log(`Skipping ${hash}, which changes nothing in this app.`);
			continue;
		}

		commits.push(commit);

		const paths = template.features.map((name) => `features/${name}/feature.json`);
		const difference = paths.length > 0 ? await $`git diff ${original}^ ${original} -- ${paths}`.text() : "";

		if (difference !== "") {
			console.log(`Make these changes of ${hash} by hand:\n${difference}`);
		}
	}

	if (commits.length > 0 && (await $`git cherry-pick ${commits}`.nothrow()).exitCode !== 0) {
		throw new FeatureError("Continue like after `git cherry-pick`, with `git cherry-pick --continue` or `--skip`.");
	}
}

async function readFeature(commit: string, name: string): Promise<Feature> {
	const names = await getFeatureNames(commit);

	if (!names.includes(name)) {
		throw new FeatureError(`Expected the name of a feature: ${names.join(", ")}.`);
	}

	return v.parse(featureSchema, await $`git show ${`${commit}:features/${name}/feature.json`}`.json());
}

async function assertCleanWorkingTree(): Promise<void> {
	if ((await $`git status --porcelain`.text()).trim() !== "") {
		throw new FeatureError("Commit or stash your changes first.");
	}
}

async function assertNoConflicts(): Promise<void> {
	if ((await $`git ls-files --unmerged`.text()).trim() !== "") {
		throw new FeatureError(
			"Resolve the conflicts, add the files with `git add`, and run `add`, `remove` or `edit` again with --continue.",
		);
	}
}

/** Languages other than the one of the messages in the code, which apps can change. */
function getMessagesPaths(): Array<{ language: string; path: string }> {
	return extractorConfig.messages.locales
		.filter((language) => language !== extractorConfig.messages.sourceLocale)
		.map((language) => {
			return { language, path: `messages/${language}.po` };
		});
}

/** `bun add` also runs the `prepare` script, which syncs `.env.local` and generates route types. */
async function install(name: string, feature: Feature, template: Template, commit: string): Promise<void> {
	const scripts = Object.entries(feature.scripts);

	if (scripts.length > 0) {
		await $`bun pm pkg set ${scripts.map(([script, command]) => `scripts.${script}=${command}`)}`;
		await $`bun fmt package.json`.quiet();
	}
	if (feature.dependencies.length > 0) {
		await $`bun add ${feature.dependencies}`;
	}
	if (feature.devDependencies.length > 0) {
		await $`bun add --dev ${feature.devDependencies}`;
	}

	await $`bun run i18n:extract`;

	for (const { language, path } of getMessagesPaths()) {
		const po = await readFile(fromRoot(path), "utf-8");
		await writeFile(fromRoot(path), fillTranslations(po, feature.translations[language] ?? {}));
	}

	await writeJson(templatePath, { ...template, commit, features: [...template.features, name].toSorted() });
	await $`git add --all`;
}

async function add(name: string, isContinue: boolean): Promise<void> {
	const template = await readTemplate();
	const commit = await getTemplateCommit(template);
	const feature = await readFeature(commit, name);

	if (template.features.includes(name)) {
		throw new FeatureError(`${name} was already added.`);
	}

	if (!isContinue) {
		await assertCleanWorkingTree();

		await mergeDifference(await render(commit, template.features), await render(commit, [...template.features, name]));
	}

	await assertNoConflicts();

	await install(name, feature, template, commit);

	console.log(`Added ${name}. What is left to do:`);
	for (const step of feature.steps) {
		console.log(`- ${step}`);
	}
}

async function remove(name: string, isContinue: boolean): Promise<void> {
	const template = await readTemplate();

	if (!template.features.includes(name)) {
		throw new FeatureError(`Expected the name of a feature that was added: ${template.features.join(", ")}.`);
	}

	const commit = await getTemplateCommit(template);
	const feature = await readFeature(commit, name);
	const features = template.features.filter((other) => other !== name);

	if (!isContinue) {
		await assertCleanWorkingTree();

		await mergeDifference(await render(commit, template.features), await render(commit, features));
	}

	await assertNoConflicts();

	/** The template, or another feature, can have added the same ones. */
	const others = await Promise.all(features.map((other) => readFeature(commit, other)));
	const original = await readPackageJson(commit);
	const current = await readPackageJson();
	const keptPackages = new Set(
		[
			...formatPackages({ ...original.dependencies, ...original.devDependencies }),
			...others.flatMap((other) => other.dependencies.concat(other.devDependencies)),
		].map((dependency) => getPackageName(dependency)),
	);
	const packages = [...feature.dependencies, ...feature.devDependencies]
		.map((dependency) => getPackageName(dependency))
		.filter(
			(dependency) =>
				!keptPackages.has(dependency) &&
				Object.hasOwn({ ...current.dependencies, ...current.devDependencies }, dependency),
		);
	const scripts = Object.keys(feature.scripts).filter((script) => !Object.hasOwn(original.scripts ?? {}, script));

	if (scripts.length > 0) {
		await $`bun pm pkg delete ${scripts.map((script) => `scripts.${script}`)}`;
		await $`bun fmt package.json`.quiet();
	}
	if (packages.length > 0) {
		await $`bun remove ${packages}`;
	}

	await $`bun run i18n:extract`;
	await writeJson(templatePath, { ...template, features });
	await $`git add --all`;

	console.log(`Removed ${name}.`);
}

/** Copies the files of a feature to their real paths. */
async function copyFiles(directory: string): Promise<void> {
	const paths = existsSync(directory)
		? await Array.fromAsync(new Bun.Glob("**/*").scan({ cwd: directory, dot: true }))
		: [];
	const existing = paths.filter((path) => existsSync(fromRoot(path)));

	if (existing.length > 0) {
		throw new FeatureError(`Nothing was changed, because the template now has these files: ${existing.join(", ")}.`);
	}

	for (const path of paths) {
		await mkdir(dirname(fromRoot(path)), { recursive: true });
		await cp(join(directory, path), fromRoot(path));
	}
}

/** Not based on a commit, like `add`, because the patch does not apply exactly after the template changed. */
async function edit(name: string, isContinue: boolean): Promise<void> {
	const template = await readTemplate();
	const commit = await getTemplateCommit(template);
	const isNew = !(await getFeatureNames(commit)).includes(name);
	const directory = fromRoot(`features/${name}`);

	if (!/^[a-z][a-z-]*$/.test(name)) {
		throw new FeatureError("Expected a name in lowercase, like `my-feature`.");
	}

	if (!isContinue) {
		await assertCleanWorkingTree();

		await copyFiles(join(directory, "files"));

		if (existsSync(join(directory, "changes.patch"))) {
			const result = await $`git apply --index --3way ${join(directory, "changes.patch")}`.nothrow();

			if (result.exitCode !== 0) {
				await assertNoConflicts();
				throw new FeatureError(`The patch of ${name} could not be merged. See the errors of git above.`);
			}
		}
	}

	await assertNoConflicts();

	const feature: Feature = isNew
		? { description: "", steps: [], dependencies: [], devDependencies: [], scripts: {}, translations: {} }
		: await readFeature(commit, name);

	if (isNew) {
		await mkdir(directory, { recursive: true });
		await writeJson(join(directory, "feature.json"), feature);
	}

	await install(name, feature, template, commit);

	console.log(
		`Change ${name}, and its description and steps in \`features/${name}/feature.json\`. Then run \`bun run feature save ${name}\`.`,
	);
}

interface Changes {
	/** New files. */
	added: Array<string>;
	/** Files of the template. */
	changed: Array<string>;
}

async function getChanges(): Promise<Changes> {
	const output = await $`git diff --cached --name-status --no-renames -z HEAD`.text();
	const fields = output.split("\0");
	const changes: Changes = { added: [], changed: [] };

	for (let index = 0; index + 1 < fields.length; index += 2) {
		const path = fields[index + 1]!;

		if (!isExcluded(path)) {
			changes[fields[index] === "A" ? "added" : "changed"].push(path);
		}
	}

	return changes;
}

async function getNewTranslations(): Promise<Feature["translations"]> {
	const translations: Feature["translations"] = {};
	const untranslated: Array<string> = [];

	for (const { language, path } of getMessagesPaths()) {
		const previous = getTranslations(await $`git show HEAD:${path}`.text());
		const added = Array.from(getTranslations(await readFile(fromRoot(path), "utf-8"))).filter(
			([message]) => !previous.has(message),
		);

		untranslated.push(
			...added.filter(([, translation]) => translation === "").map(([message]) => `- ${path}: ${message}`),
		);

		if (added.length > 0) {
			translations[language] = Object.fromEntries(added.toSorted(([a], [b]) => (a < b ? -1 : 1)));
		}
	}

	if (untranslated.length > 0) {
		throw new FeatureError(`Nothing was saved. Translate the new messages:\n${untranslated.join("\n")}`);
	}

	return translations;
}

function formatPackages(packages: Record<string, string>): Array<string> {
	return Object.entries(packages).map(([name, range]) => `${name}@${range}`);
}

async function save(name: string): Promise<void> {
	await assertNoConflicts();

	const template = await readTemplate();
	const committed = v.parse(templateSchema, await $`git show HEAD:configs/template.json`.json());

	/** `edit` records the feature last, so the dependencies and messages would otherwise be missing. */
	if (!template.features.includes(name) || committed.features.includes(name)) {
		throw new FeatureError(
			`Nothing was saved. Run \`bun run feature edit ${name}\` first, or finish it with --continue.`,
		);
	}

	await $`bun run i18n:extract`;

	const translations = await getNewTranslations();
	const previous = await readPackageJson("HEAD");
	const current = await readPackageJson();
	const directory = `features/${name}`;
	const { description, steps } = v.parse(
		v.object({ description: v.string(), steps: v.array(v.string()) }),
		await readJson(fromRoot(`${directory}/feature.json`)),
	);

	await $`git add --all`;

	const { added, changed } = await getChanges();

	if (added.length === 0 && changed.length === 0) {
		throw new FeatureError("There are no changes to save.");
	}

	const otherFeatures = (
		await $`git diff --cached --name-only HEAD -- features/ ${`:(exclude)${directory}/`}`.text()
	).trim();

	if (otherFeatures !== "") {
		throw new FeatureError(`Nothing was saved, because other features have changes:\n${otherFeatures}`);
	}

	const saved = await mkdtemp(join(tmpdir(), "feature-"));

	try {
		for (const path of added) {
			await mkdir(dirname(join(saved, "files", path)), { recursive: true });
			await cp(fromRoot(path), join(saved, "files", path));
		}
		if (changed.length > 0) {
			/** Independent of the git config of the user, like `diff.mnemonicPrefix`. */
			const options = ["--binary", "--no-color", "--no-ext-diff", "--no-renames", "--src-prefix=a/", "--dst-prefix=b/"];
			const paths = changed.map((path) => `:(literal)${path}`);
			await writeFile(
				join(saved, "changes.patch"),
				await $`git diff --cached HEAD ${options} -- ${paths}`.arrayBuffer().then((patch) => Buffer.from(patch)),
			);
		}

		await $`git read-tree --reset -u HEAD`;
		await rm(fromRoot(directory), { recursive: true, force: true });
		await cp(saved, fromRoot(directory), { recursive: true });
	} finally {
		await rm(saved, { recursive: true });
	}

	await writeJson(fromRoot(`${directory}/feature.json`), {
		description,
		steps,
		dependencies: formatPackages(getAdded(previous.dependencies, current.dependencies)),
		devDependencies: formatPackages(getAdded(previous.devDependencies, current.devDependencies)),
		scripts: getAdded(previous.scripts, current.scripts),
		translations,
	} satisfies Feature);
	await $`bun install`;

	console.log(`Saved ${name} to \`${directory}/\`, and reverted its changes.`);
}

async function list(): Promise<void> {
	const template = await readTemplate();
	const commit = await getTemplateCommit(template);

	for (const name of await getFeatureNames(commit)) {
		const { description } = await readFeature(commit, name);
		console.log(`${name}${template.features.includes(name) ? " (added)" : ""}: ${description}`);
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
	options: { continue: { type: "boolean", default: false } },
});

const [command = "", name = ""] = positionals;

try {
	switch (command) {
		case "list": {
			await list();
			break;
		}
		case "add": {
			await add(name, values.continue);
			break;
		}
		case "remove": {
			await remove(name, values.continue);
			break;
		}
		case "pick": {
			await pick(positionals.slice(1));
			break;
		}
		case "edit": {
			await edit(name, values.continue);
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
