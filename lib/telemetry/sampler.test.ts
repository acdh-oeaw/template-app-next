import { describe, expect, test } from "bun:test";

import { ROOT_CONTEXT, SpanKind } from "@opentelemetry/api";
import { SamplingDecision } from "@opentelemetry/sdk-trace";

import { sampler } from "#/lib/telemetry/sampler.ts";

const traceId = "0af7651916cd43dd8448eb211c80319c";

function sample(target: string): SamplingDecision {
	return sampler.shouldSample(ROOT_CONTEXT, traceId, "GET", SpanKind.SERVER, { "http.target": target }, []).decision;
}

describe("sampler", () => {
	test("drops requests of health checks", () => {
		expect(sample("/api/health/live")).toBe(SamplingDecision.NOT_RECORD);
		expect(sample("/api/health/ready?probe=1")).toBe(SamplingDecision.NOT_RECORD);
	});

	test("samples other requests", () => {
		expect(sample("/en")).toBe(SamplingDecision.RECORD_AND_SAMPLED);
		expect(sample("/api/health/liveness")).toBe(SamplingDecision.RECORD_AND_SAMPLED);
	});
});
