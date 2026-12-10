import { context, propagation, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { CompositePropagator, W3CBaggagePropagator, W3CTraceContextPropagator } from "@opentelemetry/core";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";

import { env } from "#/lib/env/server.ts";
import { sampler } from "#/lib/telemetry/sampler.ts";

/** The exporter only appends the path when it reads the variable itself. */
function getTracesUrl(endpoint: string): string {
	return `${endpoint.replace(/\/$/, "")}/v1/traces`;
}

/** Next.js traces requests, rendering and `fetch` once a tracer provider is registered. */
export function registerTracing(): void {
	context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
	propagation.setGlobalPropagator(
		new CompositePropagator({ propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()] }),
	);
	trace.setGlobalTracerProvider(
		new TracerProvider({
			resource: resourceFromAttributes({ "service.name": env.OTEL_SERVICE_NAME }),
			sampler,
			spanProcessors: [
				new BatchSpanProcessor({
					exporter: new OTLPTraceExporter({ url: getTracesUrl(env.OTEL_EXPORTER_OTLP_ENDPOINT) }),
				}),
			],
		}),
	);
}
