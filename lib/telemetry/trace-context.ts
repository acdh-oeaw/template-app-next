import { isSpanContextValid, trace } from "@opentelemetry/api";

/** Fields that link a log record to the active span, named as the OpenTelemetry collector parses them from json logs. */
export function getTraceContext(): Record<string, string> {
	const spanContext = trace.getActiveSpan()?.spanContext();

	if (spanContext == null || !isSpanContextValid(spanContext)) {
		return {};
	}

	return {
		trace_id: spanContext.traceId,
		span_id: spanContext.spanId,
		trace_flags: `0${spanContext.traceFlags.toString(16)}`.slice(-2),
	};
}
