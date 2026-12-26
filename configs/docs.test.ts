import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import * as path from "node:path";

const root = path.join(import.meta.dir, "..");

const files = [
	"readme.md",
	"AGENTS.md",
	...Array.from(new Bun.Glob("docs/**/*.md").scanSync({ cwd: root })),
].toSorted();

function readMarkdown(file: string): Promise<string> {
	return Bun.file(path.join(root, file)).text();
}

/** Comments in shell scripts look like headings. */
function removeCodeBlocks(markdown: string): string {
	return markdown.replaceAll(/^ *```[\s\S]+?^ *```$/gm, "");
}

/** Like GitHub creates them, for headings that are unique in their file. */
function getAnchors(markdown: string): Set<string> {
	const headings = removeCodeBlocks(markdown).matchAll(/^#{1,6} (?<text>.+)$/gm);

	return new Set(
		Array.from(headings, (match) =>
			match
				.groups!["text"]!.toLowerCase()
				.replaceAll(/[^\p{L}\p{N}\s_-]/gu, "")
				.replaceAll(" ", "-"),
		),
	);
}

async function isValid(file: string, link: string): Promise<boolean> {
	const [target = "", anchor] = link.split("#");
	const targetFile = target === "" ? file : path.join(path.dirname(file), target);

	if (!existsSync(path.join(root, targetFile))) {
		return false;
	}

	return anchor == null || getAnchors(await readMarkdown(targetFile)).has(anchor);
}

/** Links to files of the repository, and their headings, which cannot be found. */
async function getBrokenLinks(file: string): Promise<Array<string>> {
	const markdown = removeCodeBlocks(await readMarkdown(file));
	const links = Array.from(markdown.matchAll(/\]\((?<link>[^)\s]+)\)/g), (match) => match.groups!["link"]!).filter(
		(link) => !/^[a-z]+:/.test(link),
	);
	const results = await Promise.all(links.map((link) => isValid(file, link)));

	return links.filter((_, index) => results[index] !== true);
}

describe("documentation", () => {
	test.each(files)("%s only links to files and headings that exist", async (file) => {
		await expect(getBrokenLinks(file)).resolves.toStrictEqual([]);
	});
});
