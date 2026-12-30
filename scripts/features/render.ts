import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { $ } from "bun";

import { FeatureError } from "#/scripts/features/errors.ts";

/** For commits that are only used to merge, also where git has no user, like in ci. */
const identity = {
	GIT_AUTHOR_EMAIL: "feature@localhost",
	GIT_AUTHOR_NAME: "feature",
	GIT_COMMITTER_EMAIL: "feature@localhost",
	GIT_COMMITTER_NAME: "feature",
};

function getEnv(env: Record<string, string>): Record<string, string | undefined> {
	// oxlint-disable-next-line node/no-process-env -- git needs the environment of the user.
	return { ...process.env, ...env };
}

/** Creates a commit that no branch contains. */
export async function commitTree(tree: string, parent?: string): Promise<string> {
	const parents = parent != null ? ["-p", parent] : [];

	return (await $`git commit-tree ${tree} ${parents} -m feature`.env(getEnv(identity)).text()).trim();
}

/** The names of the features in `features/` of a commit. */
export async function getFeatureNames(commit: string): Promise<Array<string>> {
	const paths = await $`git ls-tree -d --name-only ${commit} features/`.text();

	return paths
		.split("\n")
		.filter((path) => path !== "")
		.map((path) => path.slice("features/".length));
}

async function renderFeature(commit: string, name: string): Promise<string> {
	const directory = await mkdtemp(join(tmpdir(), "feature-"));
	const env = getEnv({ GIT_INDEX_FILE: join(directory, "index") });
	const prefix = `features/${name}/files/`;

	try {
		await $`git read-tree ${commit}`.env(env);

		const existing = new Set((await $`git ls-files -z`.env(env).text()).split("\0"));
		const files = (await $`git ls-tree -r -z ${commit} -- ${prefix}`.text())
			.split("\0")
			.filter((entry) => entry !== "")
			.map((entry) => entry.replace(`\t${prefix}`, "\t"));
		const conflicts = files.map((entry) => entry.slice(entry.indexOf("\t") + 1)).filter((path) => existing.has(path));

		if (conflicts.length > 0) {
			throw new FeatureError(`Files of ${name} already exist in the template: ${conflicts.join(", ")}.`);
		}

		await $`git update-index -z --index-info < ${Buffer.from(files.map((entry) => `${entry}\0`).join(""))}`.env(env);

		const patchPath = `features/${name}/changes.patch`;

		if ((await $`git ls-tree --name-only ${commit} -- ${patchPath}`.text()).trim() !== "") {
			const patch = await $`git show ${commit}:${patchPath}`.arrayBuffer();
			const result = await $`git apply --cached < ${Buffer.from(patch)}`.env(env).nothrow();

			if (result.exitCode !== 0) {
				throw new FeatureError(`The patch of ${name} does not apply. Update it with \`bun run feature edit ${name}\`.`);
			}
		}

		return (await $`git write-tree`.env(env).text()).trim();
	} finally {
		await rm(directory, { recursive: true });
	}
}

/**
 * Returns the tree of the template at a commit, with features added. Each feature is added to the template on its own,
 * and then merged with the others, so that features don't depend on the order in which they are added.
 */
export async function render(commit: string, features: ReadonlyArray<string>): Promise<string> {
	let tree = (await $`git rev-parse ${`${commit}^{tree}`}`.text()).trim();

	for (const name of features.toSorted()) {
		const current = await commitTree(tree);
		const added = await commitTree(await renderFeature(commit, name));
		const result = await $`git merge-tree --write-tree --merge-base=${commit} ${current} ${added}`.quiet().nothrow();

		if (result.exitCode !== 0) {
			throw new FeatureError(`${name} conflicts with other features in the template:\n${result.stdout.toString()}`);
		}

		tree = result.stdout.toString().trim();
	}

	return tree;
}

/** Merges the difference between two trees into the working tree, which must be clean. Can leave conflicts. */
export async function mergeDifference(from: string, to: string): Promise<void> {
	if (from === to) {
		return;
	}

	const commit = await commitTree(to, await commitTree(from));
	const result = await $`git cherry-pick --no-commit ${commit}`.nothrow();

	if (result.exitCode !== 0 && (await $`git ls-files --unmerged`.text()).trim() === "") {
		throw new FeatureError("Nothing was changed. See the error of git above.");
	}
}
