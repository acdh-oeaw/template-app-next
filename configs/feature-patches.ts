import { fromRoot } from "#/configs/paths.ts";

/** Runs the checks and end-to-end tests once without and once with each opt-in feature. */
export const workflowPath = fromRoot(".github/workflows/validate.yaml");

export const matrixJobs = ["check", "e2e"] as const;

/** The matrix value for the template without opt-in features. */
export const noFeature = "none";

export function getPatchPath(name: string): string {
	return fromRoot(`features/${name}.patch`);
}

/**
 * Paths that patches leave out: dependencies and messages change too often, so applying installs and extracts them.
 * Storybook records in its lock file when it first ran in a project, so each app creates its own.
 */
export const excludedPaths = ["package.json", "bun.lock", "messages/", "features/", ".storybook/storybook.lock"];

export function getPatchedPaths(patch: string): Array<string> {
	return Array.from(patch.matchAll(/^diff --git a\/(?<path>\S+) b\/\S+$/gm), (match) => match.groups!.path!);
}

export function isExcluded(path: string): boolean {
	return excludedPaths.some((excluded) => (excluded.endsWith("/") ? path.startsWith(excluded) : path === excluded));
}

interface Workflow {
	jobs: Record<string, { strategy?: { matrix?: { feature?: Array<string> } } }>;
}

export function getMatrix(workflow: string, job: (typeof matrixJobs)[number]): Array<string> {
	return (Bun.YAML.parse(workflow) as Workflow).jobs[job]?.strategy?.matrix?.feature ?? [];
}

/** Edits the text, rather than serializing the parsed yaml, which would drop comments and anchors. */
export function setMatrix(workflow: string, features: ReadonlyArray<string>): string {
	return workflow.replaceAll(/^(?<key>\s+feature: )\[[^\]\n]*\]$/gm, `$<key>[${[noFeature, ...features].join(", ")}]`);
}
