import { createJobTemplate } from "#/configs/jobs.ts";
import type { DeployEnv } from "#/lib/env/deploy.ts";

/** Can use Helm templates in strings, like `{{ .Values.name }}`. */
export interface KubernetesResource {
	apiVersion: string;
	kind: string;
	metadata: { name: string; labels?: Record<string, string>; annotations?: Record<string, string> };
	[key: string]: unknown;
}

export interface ResourceQuantities {
	cpu?: string;
	memory?: string;
}

/** Values of the chart in `.github/actions/deploy/chart/`, whose schema has the details. */
export interface Deployment {
	/** Names and labels the Kubernetes resources, so that they can be found and removed together. */
	name: string;
	/** Must exist in the cluster. */
	namespace: string;
	/** More than one needs `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, and a shared store for rate limiting. */
	replicas?: number;
	/** Merged with the defaults of the chart. */
	resources?: { requests?: ResourceQuantities; limits?: ResourceQuantities };
	ingress: {
		/** `restricted` when GitHub cannot reach the app, like behind a login, so deploying does not check its url. */
		access: "public" | "restricted";
		/** Only `traefik-proxy-protocol` forwards the addresses of clients, which rate limiting by address needs. */
		className: "traefik" | "traefik-proxy-protocol";
		/** Take precedence over the annotations of the chart. */
		annotations?: Record<string, string>;
		/** `upstream` for domains whose tls is terminated before the cluster, by the computing center of the ÖAW. */
		tls:
			| {
					terminatedBy: "cluster";
					certIssuer: "acdh-prod" | "letsencrypt-prod";
					/** Hosts that redirect to the host of the base url, like `www.example.at` for `https://example.at`. */
					redirectHosts?: Array<string>;
			  }
			| { terminatedBy: "upstream" };
	};
	/** Other resources, like a cronjob. They get the labels of the app, but can set their own `app.kubernetes.io/name`. */
	extraResources?: Array<KubernetesResource>;
	/** Variables that differ between deployments, and are not secret. Others are set in GitHub. */
	env: DeployEnv;
}

/**
 * Indexes the documents for search with `bun run search:index`, at the schedule, and once after each deployment, so
 * that a new deployment does not wait for it. Only its jobs get the variables with the phase `job`, like the key to
 * index.
 */
function createSearchIndexCronJob(schedule: string): KubernetesResource {
	return {
		apiVersion: "batch/v1",
		kind: "CronJob",
		metadata: {
			/** At most 52 characters, which the longest name of a deployment allows with this suffix. */
			name: "{{ .Values.name }}-index",
			labels: { "app.kubernetes.io/name": "search-index" },
			annotations: { "acdh.oeaw.ac.at/run-after-deploy": "true" },
		},
		spec: {
			schedule,
			timeZone: "Europe/Vienna",
			/** Runs must not overlap, because one could switch the alias to a collection that another deletes. */
			concurrencyPolicy: "Forbid",
			jobTemplate: createJobTemplate({
				name: "search-index",
				command: ["bun", "jobs/search-index.js"],
				backoffLimit: 2,
				resources: { requests: { cpu: "50m", memory: "128Mi" }, limits: { memory: "512Mi" } },
			}),
		},
	};
}

/**
 * Deletes the search index with the preview of a pull request. Suspended, because only the action that deletes previews
 * runs it.
 */
function createSearchDeleteCronJob(): KubernetesResource {
	return {
		apiVersion: "batch/v1",
		kind: "CronJob",
		metadata: {
			name: "{{ .Values.name }}-cleanup",
			labels: { "app.kubernetes.io/name": "search-delete" },
			annotations: { "acdh.oeaw.ac.at/run-before-delete": "true" },
		},
		spec: {
			suspend: true,
			/** Required, also when suspended. */
			schedule: "0 0 1 1 *",
			jobTemplate: createJobTemplate({
				name: "search-delete",
				command: ["bun", "jobs/search-delete.js"],
				backoffLimit: 2,
				activeDeadlineSeconds: 5 * 60,
				resources: { requests: { cpu: "50m", memory: "128Mi" }, limits: { memory: "512Mi" } },
			}),
		},
	};
}

/** By GitHub environment. `bun test` checks that deployments do not share a host or resources. */
export const deployments = {
	production: {
		name: "frontend",
		namespace: "template-app-next",
		ingress: {
			access: "public",
			className: "traefik",
			tls: { terminatedBy: "cluster", certIssuer: "acdh-prod" },
		},
		extraResources: [createSearchIndexCronJob("0 3 * * *")],
		env: {
			NEXT_PUBLIC_APP_BASE_URL: "https://template-app-next.acdh-dev.oeaw.ac.at",
			OTEL_SERVICE_NAME: "template-app-next",
			TRUSTED_PROXY_COUNT: "1",
		},
	},
	/** Not in the namespace of production, so that nothing that cleans up here can affect it. */
	development: {
		name: "frontend-development",
		namespace: "template-app-next-development",
		ingress: {
			access: "public",
			className: "traefik",
			tls: { terminatedBy: "cluster", certIssuer: "acdh-prod" },
		},
		extraResources: [createSearchIndexCronJob("0 3 * * *")],
		env: {
			NEXT_PUBLIC_APP_BASE_URL: "https://template-app-next-development.acdh-dev.oeaw.ac.at",
			OTEL_SERVICE_NAME: "template-app-next-development",
			TRUSTED_PROXY_COUNT: "1",
			TYPESENSE_COLLECTION: "template-app-next-development",
		},
	},
} satisfies Record<string, Deployment>;

/** Deployments of pull requests, which are deleted by name. Not in the namespace of production. */
export const previews = {
	/** Followed by the number of the pull request. The action that deletes previews requires that it ends with `-pr-`. */
	namePrefix: "frontend-pr-",
	namespace: deployments.development.namespace,
};

export function createPreviewDeployment(pullRequest: number): Deployment {
	const id = `template-app-next-pr-${String(pullRequest)}`;

	return {
		name: `${previews.namePrefix}${String(pullRequest)}`,
		namespace: previews.namespace,
		ingress: {
			access: "public",
			className: "traefik",
			tls: { terminatedBy: "cluster", certIssuer: "acdh-prod" },
		},
		extraResources: [createSearchIndexCronJob("0 3 * * *"), createSearchDeleteCronJob()],
		env: {
			NEXT_PUBLIC_APP_BASE_URL: `https://${id}.acdh-dev.oeaw.ac.at`,
			OTEL_SERVICE_NAME: id,
			TRUSTED_PROXY_COUNT: "1",
			TYPESENSE_COLLECTION: id,
		},
	};
}

/** Without `image`, `env`, `jobEnv` and `managedBy`, which the deploy action sets. */
export type ChartValues = Omit<Deployment, "env"> & { serviceId: string; baseUrl: string };

export function getChartValues({ env, ...deployment }: Deployment, serviceId: string): ChartValues {
	return { ...deployment, serviceId, baseUrl: env.NEXT_PUBLIC_APP_BASE_URL };
}
