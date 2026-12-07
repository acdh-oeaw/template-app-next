import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";

import {
	getMatrix,
	getPatchedPaths,
	getPatchPath,
	isExcluded,
	matrixJobs,
	noFeature,
	workflowPath,
} from "#/configs/feature-patches.ts";
import { type Feature, features, type OptInFeature, type OptOutFeature } from "#/configs/features.ts";
import { fromRoot } from "#/configs/paths.ts";
import packageJson from "#/package.json";

const composeFile = fromRoot("docker/compose.yaml");

interface Service {
	image: string;
}

async function getComposeServiceImages(): Promise<Record<string, string>> {
	if (!existsSync(composeFile)) {
		return {};
	}

	const compose = Bun.YAML.parse(await Bun.file(composeFile).text()) as { services?: Record<string, Service> };

	return Object.fromEntries(Object.entries(compose.services ?? {}).map(([name, service]) => [name, service.image]));
}

async function getComposeServices(): Promise<Array<string>> {
	return Object.keys(await getComposeServiceImages());
}

const installed = new Set([...Object.keys(packageJson.dependencies), ...Object.keys(packageJson.devDependencies)]);

const entries = Object.entries(features) as Array<[string, Feature]>;
const optOut = entries.filter((entry): entry is [string, OptOutFeature] => entry[1].kind === "opt-out");
const optIn = entries.filter((entry): entry is [string, OptInFeature] => entry[1].kind === "opt-in");

describe.each(optOut)("opt-out feature %s", (_name, feature) => {
	test("lists paths that exist", () => {
		expect(feature.paths.filter((path) => !existsSync(fromRoot(path)))).toStrictEqual([]);
	});

	test("lists dependencies in `package.json`", () => {
		expect(feature.dependencies.filter((dependency) => !installed.has(dependency))).toStrictEqual([]);
	});

	test("lists services in `docker/compose.yaml`", async () => {
		const services = new Set(await getComposeServices());

		expect(feature.composeServices.filter((service) => !services.has(service))).toStrictEqual([]);
	});
});

describe.each(optIn)("opt-in feature %s", (name, feature) => {
	test("has a patch, which leaves out dependencies and messages", async () => {
		const patch = await Bun.file(getPatchPath(name)).text();

		expect(getPatchedPaths(patch).filter((path) => isExcluded(path))).toStrictEqual([]);
	});

	test("lists dependencies that are not installed yet", () => {
		const dependencies = [...feature.dependencies, ...feature.devDependencies];

		expect(dependencies.filter((dependency) => installed.has(dependency))).toStrictEqual([]);
	});

	test("lists scripts that are not in `package.json` yet", () => {
		const scripts = Object.keys({ ...feature.scripts });

		expect(scripts.filter((script) => Object.hasOwn(packageJson.scripts, script))).toStrictEqual([]);
	});
});

/** While editing an opt-in feature, its patch has turned it into an opt-out feature, which the matrix still lists. */
test.each(matrixJobs)("the `%s` job runs once without and once with each opt-in feature", async (job) => {
	const [first, ...rest] = getMatrix(await Bun.file(workflowPath).text(), job);

	expect(first).toBe(noFeature);
	expect(rest.filter((name) => !Object.hasOwn(features, name))).toStrictEqual([]);
	expect(optIn.map(([name]) => name).filter((name) => !rest.includes(name))).toStrictEqual([]);
});

async function getE2eServiceImages(): Promise<Record<string, string>> {
	const workflow = Bun.YAML.parse(await Bun.file(workflowPath).text()) as {
		jobs: { e2e: { services?: Record<string, Service> } };
	};

	return Object.fromEntries(
		Object.entries(workflow.jobs.e2e.services ?? {}).map(([name, service]) => [name, service.image]),
	);
}

/** So that removing a service from `docker/compose.yaml` with its feature also finds it in ci. */
test("the `e2e` job runs services of `docker/compose.yaml`, with the same image", async () => {
	const images = await getComposeServiceImages();
	const services = Object.entries(await getE2eServiceImages());

	expect(services.filter(([name, image]) => images[name] !== image)).toStrictEqual([]);
});
