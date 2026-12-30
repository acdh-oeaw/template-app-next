import * as v from "valibot";

const packages = v.array(
	v.pipe(v.string(), v.regex(/^(?:@[^/@\s]+\/)?[^/@\s]+@\S+$/, "Expected a package with a version range.")),
);

/** `features/<name>/feature.json`. `bun run feature save` writes everything except for the description and steps. */
export const featureSchema = v.strictObject({
	description: v.pipe(v.string(), v.nonEmpty("Describe the feature.")),
	/** What is left to do after adding the feature, like setting a GitHub secret. */
	steps: v.array(v.pipe(v.string(), v.nonEmpty())),
	/** With the version range that the feature was tested with, like `package@^1.0.0`. */
	dependencies: packages,
	devDependencies: packages,
	scripts: v.record(v.string(), v.string()),
	/** Of the messages that the feature adds, by language. */
	translations: v.record(v.string(), v.record(v.string(), v.string())),
});

export type Feature = v.InferOutput<typeof featureSchema>;

/** `configs/template.json`. */
export const templateSchema = v.strictObject({
	repository: v.pipe(v.string(), v.url()),
	/** The commit of the template that the app was created from, or last updated to. `null` in the template. */
	commit: v.nullable(v.string()),
	/** The features that were added from `features/` of the template. Older apps don't have this field. */
	features: v.optional(v.array(v.string()), []),
});

export type Template = v.InferOutput<typeof templateSchema>;

export interface PackageJson {
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	scripts?: Record<string, string>;
}

/** Without the version range, like `@scope/package` for `@scope/package@^1.0.0`. */
export function getPackageName(dependency: string): string {
	return dependency.replace(/(?<=.)@.*$/, "");
}

/** The entries of `current` that are not in `previous`. */
export function getAdded(
	previous: Readonly<Record<string, string>> = {},
	current: Readonly<Record<string, string>> = {},
): Record<string, string> {
	return Object.fromEntries(Object.entries(current).filter(([key]) => !Object.hasOwn(previous, key)));
}

/**
 * Paths that a feature cannot change with files or its patch, because they are generated, or changed by adding a
 * feature. Storybook records in its lock file when it first ran in a project, so each app creates its own.
 */
export const excludedPaths = [
	".storybook/storybook.lock",
	"bun.lock",
	"configs/template.json",
	"features/",
	"messages/",
	"package.json",
];

/** Paths that apps don't have, so changes to them are not picked. */
export const templatePaths = [
	".claude/skills/template-setup/",
	"TODO.md",
	"configs/template.json",
	"features/",
	"scripts/features/available-features.test.ts",
];

export function isExcluded(path: string): boolean {
	return excludedPaths.some((excluded) => (excluded.endsWith("/") ? path.startsWith(excluded) : path === excluded));
}

export function getPatchedPaths(patch: string): Array<string> {
	return Array.from(patch.matchAll(/^diff --git a\/(?<path>.+) b\/\k<path>$/gm), (match) => match.groups!.path!);
}
