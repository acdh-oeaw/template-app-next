import type { ResourceQuantities } from "#/configs/deployments.ts";

interface JobOptions {
	/** Not the name of the app, because its service sends requests to all pods with that name. */
	name: string;
	/** Scripts must be bundled into the image, see `docs/deployment.md`. */
	command: Array<string>;
	/** Number of retries. */
	backoffLimit: number;
	/** Stops the job after this time. Required for jobs that run before the rollout, which waits for them. */
	activeDeadlineSeconds?: number;
	resources: { requests: ResourceQuantities; limits: ResourceQuantities };
}

interface JobTemplate {
	metadata: { labels: Record<string, string> };
	spec: Record<string, unknown>;
}

/**
 * The labels and spec of a job that runs a command in the image of the app, for a `Job` or a `CronJob` in
 * `extraResources`. It gets the variables of the app, and those with the phase `job`.
 */
export function createJobTemplate(options: JobOptions): JobTemplate {
	const { name, command, backoffLimit, activeDeadlineSeconds, resources } = options;

	/** So that `deploy.sh` finds the jobs, which keeps the secrets they use. */
	const labels = {
		"app.kubernetes.io/name": name,
		"app.kubernetes.io/instance": "{{ .Values.name }}",
		"app.kubernetes.io/managed-by": "{{ .Values.managedBy }}",
	};

	return {
		metadata: { labels },
		spec: {
			...(activeDeadlineSeconds != null && { activeDeadlineSeconds }),
			backoffLimit,
			/** Also deletes the jobs that deployments create, which the history limits of a cronjob do not. */
			ttlSecondsAfterFinished: 7 * 24 * 60 * 60,
			template: {
				metadata: { labels },
				spec: {
					restartPolicy: "Never",
					automountServiceAccountToken: false,
					securityContext: {
						runAsNonRoot: true,
						runAsUser: 1000,
						runAsGroup: 1000,
						fsGroup: 1000,
						seccompProfile: { type: "RuntimeDefault" },
					},
					containers: [
						{
							name,
							image: "{{ .Values.image }}",
							command,
							envFrom: [
								{ secretRef: { name: '{{ include "app.envSecretName" . }}' } },
								{ secretRef: { name: '{{ include "app.jobEnvSecretName" . }}' } },
							],
							securityContext: {
								allowPrivilegeEscalation: false,
								readOnlyRootFilesystem: true,
								capabilities: { drop: ["ALL"] },
							},
							resources,
							/** Writable, unlike the root filesystem. A path in the container, not on this system. */
							// oxlint-disable-next-line bun/no-literal-temp-dir
							volumeMounts: [{ name: "tmp", mountPath: "/tmp" }],
						},
					],
					volumes: [{ name: "tmp", emptyDir: {} }],
				},
			},
		},
	};
}
