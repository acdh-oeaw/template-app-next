import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { $ } from "bun";

import { fromRoot } from "#/configs/paths.ts";
import { mergeDifference, render, renderCommit } from "#/scripts/features/render.ts";

const lines = Array.from({ length: 20 }, (_, index) => `line ${String(index)}`);
const page = "app/[locale]/(news)/page.tsx";

let directory = "";
/** Commits of the template: the first one, and one that changes it and its feature. */
let first = "";
let second = "";

async function write(path: string, content: string): Promise<void> {
	await mkdir(dirname(join(directory, path)), { recursive: true });
	await writeFile(join(directory, path), content);
}

function read(path: string): Promise<string> {
	return readFile(join(directory, path), "utf-8");
}

async function commit(message: string): Promise<string> {
	await $`git add --all`;
	await $`git commit --quiet --no-verify --message ${message}`;

	return (await $`git rev-parse HEAD`.text()).trim();
}

/** The shared file, with the lines that the template, the feature and the app change. */
function getShared(changes: Record<number, string>): string {
	return `${lines.map((line, index) => changes[index] ?? line).join("\n")}\n`;
}

async function writePatch(from: string, to: string): Promise<void> {
	await write("shared.txt", from);
	await $`git add shared.txt`;
	await write("shared.txt", to);
	await write("features/news/changes.patch", await $`git diff --src-prefix=a/ --dst-prefix=b/ -- shared.txt`.text());
	await write("shared.txt", from);
}

/** Creates an app from the first commit, without the folder of the features, which changed a line itself. */
async function createApp(): Promise<void> {
	await $`git reset --quiet --hard`;
	await $`git switch --quiet --force-create app ${first}`;
	await $`git rm -r --quiet features`;
	await write("shared.txt", getShared({ 18: "app" }));
	await commit("create app");
}

async function addNews(): Promise<void> {
	await mergeDifference(await render(first, []), await render(first, ["news"]));
	await commit("add news");
}

beforeAll(async () => {
	directory = await mkdtemp(join(tmpdir(), "render-test-"));
	$.cwd(directory);

	await $`git init --quiet`;
	await $`git config user.name Test && git config user.email test@example.com && git config commit.gpgSign false`;

	await writePatch(getShared({}), getShared({ 10: "news" }));
	await write(`features/news/files/${page}`, "news\n");
	first = await commit("template");

	await writePatch(getShared({ 2: "template" }), getShared({ 2: "template", 10: "better news" }));
	await write(`features/news/files/${page}`, "better news\n");
	second = await commit("improve news");
});

afterAll(async () => {
	$.cwd(fromRoot("."));
	await rm(directory, { recursive: true });
});

test("adding a feature keeps the changes of the app, and removing it restores them", async () => {
	await createApp();
	await addNews();

	await expect(read(page)).resolves.toBe("news\n");
	await expect(read("shared.txt")).resolves.toBe(getShared({ 10: "news", 18: "app" }));

	await mergeDifference(await render(first, ["news"]), await render(first, []));

	await expect($`git diff HEAD~1`.text()).resolves.toBe("");
});

test("picking a commit of the template also changes the added feature", async () => {
	await createApp();
	await addNews();
	await $`git cherry-pick ${await renderCommit(second, ["news"])}`.quiet();

	await expect(read(page)).resolves.toBe("better news\n");
	await expect(read("shared.txt")).resolves.toBe(getShared({ 2: "template", 10: "better news", 18: "app" }));
	await expect($`git log -1 --format=%B`.text()).resolves.toBe(
		`improve news\n\n(cherry picked from commit ${second})\n\n`,
	);
});

test("picking a commit of the template leaves out features that were not added", async () => {
	await createApp();
	await $`git cherry-pick ${await renderCommit(second, [])}`.quiet();

	await expect(read("shared.txt")).resolves.toBe(getShared({ 2: "template", 18: "app" }));
	await expect($`git ls-files`.text()).resolves.toBe("shared.txt\n");
});
