import * as v from "valibot";

/** The default is the collector of the ACDH cluster. */
export const telemetryEnvEntries = {
	OTEL_EXPORTER_OTLP_ENDPOINT: v.optional(
		v.pipe(
			v.string(),
			v.url(),
			v.description(
				"Base url of the OpenTelemetry collector that receives the traces of the app, over OTLP with http, which sends them to `/v1/traces`.",
			),
			v.metadata({ dev: "http://localhost:4318" }),
		),
		"http://k8s-infra-otel-agent.signoz-k8s-infra:4318",
	),
	OTEL_SERVICE_NAME: v.pipe(
		v.string(),
		v.nonEmpty(),
		v.description("Name of the app in its traces."),
		v.metadata({ dev: "template-app-next" }),
	),
} satisfies v.ObjectEntries;
