import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
	createPreviewDeployment,
	type Deployment,
	deployments,
	getChartValues,
	previews,
} from "#/configs/deployments.ts";
import { createJobTemplate } from "#/configs/jobs.ts";
import { fromRoot } from "#/configs/paths.ts";

const all: Array<Deployment> = [...Object.values(deployments), createPreviewDeployment(1), createPreviewDeployment(12)];

function getDuplicates(values: Array<string>): Array<string> {
	return values.filter((value, index) => values.indexOf(value) !== index);
}

function getRedirectHosts({ ingress }: Deployment): Array<string> {
	return ingress.tls.terminatedBy === "cluster" ? (ingress.tls.redirectHosts ?? []) : [];
}

function trustsProxyWithoutAddresses({ env, ingress }: Deployment): boolean {
	return ingress.className === "traefik" && Number(env.TRUSTED_PROXY_COUNT ?? 0) > 0;
}

test("deployments have different hosts", () => {
	const hosts = all.flatMap((deployment) => [
		new URL(deployment.env.NEXT_PUBLIC_APP_BASE_URL).host,
		...getRedirectHosts(deployment),
	]);

	expect(getDuplicates(hosts)).toStrictEqual([]);
});

/** Also in different namespaces, so that moving them into one is safe. */
test("deployments have different names", () => {
	expect(getDuplicates(all.map(({ name }) => name))).toStrictEqual([]);
});

/** Otherwise all clients share the address of a proxy, and one rate limit. */
test("deployments only trust proxies that forward the addresses of clients", () => {
	expect(all.filter((deployment) => trustsProxyWithoutAddresses(deployment)).map(({ name }) => name)).toStrictEqual([]);
});

describe("previews", () => {
	/** The action that deletes a preview also deletes its volumes, and only checks the name. */
	test("have names that no other deployment has", () => {
		expect(previews.namePrefix).toEndWith("-pr-");

		for (const { name } of Object.values(deployments)) {
			expect(name).not.toMatch(/-pr-\d+$/);
		}
	});

	test("are not in the namespace of production", () => {
		expect(previews.namespace).not.toBe(deployments.production.namespace);
	});
});

interface Resource {
	apiVersion: string;
	kind: string;
	metadata: { name: string; labels?: Record<string, string>; annotations?: Record<string, string> };
	spec?: Record<string, unknown>;
	data?: Record<string, string>;
}

const directory = mkdtempSync(join(tmpdir(), "chart-"));
let count = 0;

/** Throws with the message of Helm, like for values that do not match the schema. */
function render(values: object, env?: Record<string, string>, jobEnv?: Record<string, string>): Array<Resource> {
	const file = join(directory, `values-${String(count++)}.json`);
	writeFileSync(file, JSON.stringify({ ...values, env: env ?? { SERVICE_ID: "1" }, jobEnv: jobEnv ?? {} }));

	const result = Bun.spawnSync([
		"helm",
		"template",
		"app",
		fromRoot(".github/actions/deploy/chart"),
		"--values",
		file,
		"--set-string",
		"image=ghcr.io/acdh-oeaw/app@sha256:0,managedBy=deploy-action",
	]);

	if (!result.success) {
		throw new Error(result.stderr.toString());
	}

	return (Bun.YAML.parse(result.stdout.toString()) as Array<Resource | null>).filter((resource) => resource != null);
}

function find(resources: Array<Resource>, kind: string): Resource {
	const resource = resources.find((resource) => resource.kind === kind);

	if (resource == null) {
		throw new Error(`No ${kind}`);
	}

	return resource;
}

function findSecret(resources: Array<Resource>, prefix: string): Resource {
	const secret = resources.find(({ kind, metadata }) => kind === "Secret" && metadata.name.startsWith(prefix));

	if (secret == null) {
		throw new Error(`No secret ${prefix}`);
	}

	return secret;
}

const base = getChartValues(deployments.production, "1");

/** In CI, the workflow installs Helm, so a missing Helm fails there. */
describe.skipIf(Bun.which("helm") == null && process.env.CI == null)("chart", () => {
	test.each(all.map((deployment) => [deployment.name, deployment] as const))("renders %s", (_name, deployment) => {
		const resources = render(getChartValues(deployment, "1"));

		for (const { metadata } of resources) {
			expect(metadata.labels).toMatchObject({
				"app.kubernetes.io/instance": deployment.name,
				"app.kubernetes.io/managed-by": "deploy-action",
			});
		}
	});

	test.each(all.map((deployment) => [deployment.name, deployment] as const))(
		"%s only references its secrets",
		(_name, deployment) => {
			const resources = render(getChartValues(deployment, "1"), { A: "1" }, { B: "1" });
			const secrets = new Set(resources.filter(({ kind }) => kind === "Secret").map(({ metadata }) => metadata.name));
			const references = Array.from(
				JSON.stringify(resources).matchAll(/"secretRef":\{"name":"(?<name>[^"]*)"/g),
				(match) => match.groups!.name!,
			);

			expect(references).not.toBeEmpty();
			expect(references.filter((name) => !secrets.has(name))).toStrictEqual([]);
		},
	);

	test("names the secret after its values", () => {
		const [first, second] = [render(base, { A: "1" }), render(base, { A: "2" })].map((resources) => {
			const secret = findSecret(resources, "frontend-env-");
			const deployment = JSON.stringify(find(resources, "Deployment"));

			expect(deployment).toContain(`"name":"${secret.metadata.name}"`);

			return secret.metadata.name;
		});

		expect(first).not.toBe(second);
	});

	test("terminates tls in the cluster", () => {
		const ingress = find(render(base), "Ingress");

		expect(ingress.metadata.annotations).toMatchObject({
			"cert-manager.io/cluster-issuer": "acdh-prod",
			"traefik.ingress.kubernetes.io/router.middlewares": expect.stringContaining("redirect-https") as string,
		});
		expect(ingress.spec).toHaveProperty("tls");
	});

	test("does not redirect to https when tls is terminated upstream", () => {
		const ingress = find(
			render({ ...base, ingress: { ...base.ingress, tls: { terminatedBy: "upstream" } } }),
			"Ingress",
		);

		expect(ingress.metadata.annotations).toStrictEqual({
			"traefik.ingress.kubernetes.io/router.middlewares": "kube-system-compress@kubernetescrd",
		});
		expect(ingress.spec).not.toHaveProperty("tls");
	});

	test("lets annotations of the app take precedence", () => {
		const annotations = { "traefik.ingress.kubernetes.io/router.middlewares": "a" };
		const ingress = find(render({ ...base, ingress: { ...base.ingress, annotations } }), "Ingress");

		expect(ingress.metadata.annotations).toMatchObject(annotations);
	});

	test("redirects other hosts to the host of the base url", () => {
		const tls = { terminatedBy: "cluster", certIssuer: "letsencrypt-prod", redirectHosts: ["www.example.at"] };
		const resources = render({ ...base, baseUrl: "https://example.at", ingress: { ...base.ingress, tls } });

		expect(find(resources, "Gateway").spec).toMatchObject({
			listeners: [
				{ name: "http-www-example-at", hostname: "www.example.at", protocol: "HTTP" },
				{ name: "https-www-example-at", hostname: "www.example.at", protocol: "HTTPS" },
			],
		});
		expect(find(resources, "HTTPRoute").spec).toMatchObject({
			hostnames: ["www.example.at"],
			rules: [{ filters: [{ requestRedirect: { hostname: "example.at", statusCode: 301 } }] }],
		});
	});

	test("rejects redirect hosts when tls is terminated upstream", () => {
		const tls = { terminatedBy: "upstream", redirectHosts: ["www.example.at"] };

		expect(() => render({ ...base, ingress: { ...base.ingress, tls } })).toThrow(/redirectHosts/);
	});

	test("rejects invalid redirect hosts", () => {
		const tls = { terminatedBy: "cluster", certIssuer: "acdh-prod", redirectHosts: ["https://www.example.at"] };

		expect(() => render({ ...base, ingress: { ...base.ingress, tls } })).toThrow(/redirectHosts/);
	});

	test("merges resources with the defaults of the chart", () => {
		const resources = { requests: { memory: "512Mi" }, limits: { cpu: "1" } };
		const deployment = JSON.stringify(find(render({ ...base, resources }), "Deployment"));

		expect(deployment).toContain(
			'"resources":{"limits":{"cpu":"1","memory":"1Gi"},"requests":{"cpu":"100m","memory":"512Mi"}}',
		);
	});

	test.each([{ requests: { memory: "512 MB" } }, { limits: { gpu: "1" } }])("rejects resources %j", (resources) => {
		expect(() => render({ ...base, resources })).toThrow(/resources/);
	});

	test("gives the variables of jobs only to the resources that reference their secret", () => {
		const job = {
			apiVersion: "batch/v1",
			kind: "Job",
			metadata: { name: "{{ .Values.name }}-job" },
			spec: {
				envFrom: [
					{ secretRef: { name: '{{ include "app.envSecretName" . }}' } },
					{ secretRef: { name: '{{ include "app.jobEnvSecretName" . }}' } },
				],
			},
		};
		const resources = render({ ...base, extraResources: [job] }, { SERVICE_ID: "1" }, { JOB_KEY: "key" });
		const jobSecret = findSecret(resources, "frontend-job-env-");
		const appSecret = findSecret(resources, "frontend-env-");

		expect(jobSecret.data).toContainKey("JOB_KEY");
		expect(appSecret.data).not.toContainKey("JOB_KEY");
		expect(JSON.stringify(find(resources, "Deployment"))).not.toContain(jobSecret.metadata.name);
		expect(JSON.stringify(find(resources, "Job"))).toContain(`"name":"${jobSecret.metadata.name}"`);
		expect(JSON.stringify(find(resources, "Job"))).toContain(`"name":"${appSecret.metadata.name}"`);
	});

	describe("jobs that run before the rollout", () => {
		const annotations = { "acdh.oeaw.ac.at/run-before-rollout": "true" };
		const options = {
			name: "migrate",
			command: ["bun", "jobs/migrate.js"],
			backoffLimit: 0,
			resources: { requests: {}, limits: {} },
		};
		const metadata = { name: "{{ .Values.name }}-migrate", annotations };

		test("render with the image and the variables of the app", () => {
			const { spec } = createJobTemplate({ ...options, activeDeadlineSeconds: 600 });
			const resources = render({ ...base, extraResources: [{ apiVersion: "batch/v1", kind: "Job", metadata, spec }] });
			const job = find(resources, "Job");

			expect(job.metadata).toMatchObject({ name: "frontend-migrate", annotations });
			expect(JSON.stringify(job)).toContain('"image":"ghcr.io/acdh-oeaw/app@sha256:0"');
			expect(JSON.stringify(job)).toContain(`"name":"${findSecret(resources, "frontend-env-").metadata.name}"`);
		});

		test("need a deadline, because the deployment waits for them", () => {
			const { spec } = createJobTemplate(options);

			expect(() =>
				render({ ...base, extraResources: [{ apiVersion: "batch/v1", kind: "Job", metadata, spec }] }),
			).toThrow(/activeDeadlineSeconds/);
		});

		test("cannot be of another kind", () => {
			const cronJob = { apiVersion: "batch/v1", kind: "CronJob", metadata, spec: {} };

			expect(() => render({ ...base, extraResources: [cronJob] })).toThrow(/not a Job/);
		});
	});

	describe("cronjobs that run before deleting", () => {
		const metadata = {
			name: "{{ .Values.name }}-cleanup",
			annotations: { "acdh.oeaw.ac.at/run-before-delete": "true" },
		};

		test("need a deadline, because deleting waits for them", () => {
			const cronJob = { apiVersion: "batch/v1", kind: "CronJob", metadata, spec: {} };

			expect(() => render({ ...base, extraResources: [cronJob] })).toThrow(/activeDeadlineSeconds/);
		});

		test("cannot be of another kind", () => {
			const job = { apiVersion: "batch/v1", kind: "Job", metadata, spec: { activeDeadlineSeconds: 1 } };

			expect(() => render({ ...base, extraResources: [job] })).toThrow(/not a CronJob/);
		});
	});

	/** Kubernetes rejects longer names of cronjobs, whose jobs add a suffix. */
	test("names cronjobs with at most 52 characters, also for the longest name of a deployment", () => {
		const resources = render({ ...getChartValues(createPreviewDeployment(1), "1"), name: "a".repeat(40) });

		for (const { metadata } of resources.filter(({ kind }) => kind === "CronJob")) {
			expect(metadata.name.length).toBeLessThanOrEqual(52);
		}
	});

	test("rejects names that are too long for the names derived from them", () => {
		expect(() => render({ ...base, name: "a".repeat(41) })).toThrow(/name/);
	});

	test("adds the labels of the app to extra resources", () => {
		const cronJob = {
			apiVersion: "batch/v1",
			kind: "CronJob",
			metadata: { name: "{{ .Values.name }}-index", labels: { "app.kubernetes.io/name": "index" } },
			spec: { schedule: "0 3 * * *" },
		};
		const resource = find(render({ ...base, extraResources: [cronJob] }), "CronJob");

		expect(resource.metadata).toStrictEqual({
			name: "frontend-index",
			labels: {
				"app.kubernetes.io/name": "index",
				"app.kubernetes.io/instance": "frontend",
				"app.kubernetes.io/managed-by": "deploy-action",
				ID: "1",
			},
		});
	});
});
