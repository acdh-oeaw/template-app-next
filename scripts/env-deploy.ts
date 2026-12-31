import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

import * as v from "valibot";

import { createPreviewDeployment, type Deployment, deployments, getChartValues } from "#/configs/deployments.ts";
import { type EnvValues, selectDeployEnv, serializeDotenv } from "#/lib/env/deploy.ts";
import { EnvError } from "#/lib/env/parse.ts";

const valuesSchema = v.pipe(v.string(), v.parseJson(), v.record(v.string(), v.string()));

function parseValues(key: string, input: string | undefined): EnvValues {
	const result = v.safeParse(valuesSchema, input);

	if (!result.success) {
		/** Not the issues, which contain the input. */
		throw new EnvError(`\`${key}\` must be a json object of strings.`);
	}

	return result.output;
}

const { values } = parseArgs({
	args: Bun.argv.slice(2),
	options: { environment: { type: "string" }, "out-dir": { type: "string" }, "pull-request": { type: "string" } },
});

/** Either the environment, or the pull request to preview. */
function getDeployment(environment: string | undefined, pullRequest: string | undefined): Deployment {
	if (environment != null && pullRequest != null) {
		throw new Error("Pass either `--environment` or `--pull-request`.");
	}

	if (pullRequest != null) {
		return createPreviewDeployment(
			v.parse(v.pipe(v.string(), v.digits(), v.toNumber(), v.integer(), v.minValue(1)), pullRequest),
		);
	}

	return deployments[v.parse(v.picklist(Object.keys(deployments) as Array<keyof typeof deployments>), environment)];
}

const outDir = v.parse(v.string(), values["out-dir"]);
const deployment = getDeployment(values.environment, values["pull-request"]);

try {
	const env = selectDeployEnv([
		{ name: "configs/deployments.ts", kind: "plain", values: deployment.env },
		{ name: "GitHub variable", kind: "plain", values: parseValues("DEPLOY_VARIABLES", process.env.DEPLOY_VARIABLES) },
		{ name: "GitHub secret", kind: "secret", values: parseValues("DEPLOY_SECRETS", process.env.DEPLOY_SECRETS) },
	]);

	const files = {
		build: join(outDir, "build.env"),
		runtime: join(outDir, "runtime.json"),
		job: join(outDir, "job.json"),
		values: join(outDir, "values.json"),
	};

	await mkdir(outDir, { recursive: true });
	await writeFile(files.build, serializeDotenv(env.build), { mode: 0o600 });
	await writeFile(files.runtime, JSON.stringify(env.runtime), { mode: 0o600 });
	await writeFile(files.job, JSON.stringify(env.job), { mode: 0o600 });
	/** `SERVICE_ID` is required by the schema. */
	await writeFile(files.values, JSON.stringify(getChartValues(deployment, env.runtime.SERVICE_ID!)));

	const outputs = {
		"base-url": deployment.env.NEXT_PUBLIC_APP_BASE_URL,
		"build-env-file": files.build,
		"runtime-env-file": files.runtime,
		"job-env-file": files.job,
		"values-file": files.values,
	};

	if (process.env.GITHUB_OUTPUT != null) {
		const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}\n`);
		await appendFile(process.env.GITHUB_OUTPUT, lines.join(""));
	}
} catch (error) {
	if (!(error instanceof EnvError)) {
		throw error;
	}

	console.error(error.message);
	process.exitCode = 1;
}
