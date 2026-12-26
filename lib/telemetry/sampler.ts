import { ParentBasedSampler, type Sampler, SamplingDecision } from "@opentelemetry/sdk-trace";

/** Probes hit the health checks every few seconds. */
const healthCheck = /^\/api\/health\/(?:live|ready)(?:\?|$)/;

/** Next.js sets the path of a request as `http.target` when it starts the span of the request. */
const rootSampler: Sampler = {
	shouldSample(_context, _traceId, _spanName, _spanKind, attributes) {
		const target = attributes["http.target"];
		const isHealthCheck = typeof target === "string" && healthCheck.test(target);

		return { decision: isHealthCheck ? SamplingDecision.NOT_RECORD : SamplingDecision.RECORD_AND_SAMPLED };
	},
	toString() {
		return "HealthCheckSampler";
	},
};

/** Spans inside a request follow the decision for the request. */
export const sampler = new ParentBasedSampler({ root: rootSampler });
