# OpenTelemetry

[`instrumentation.ts`](../../instrumentation.ts) registers an [OpenTelemetry](https://opentelemetry.io) tracer provider from
[`lib/telemetry/`](../../lib/telemetry/) at server startup. Next.js then traces each request, with spans for rendering, route
handlers, `generateMetadata` and `fetch`. Set `NEXT_OTEL_VERBOSE=1` for more spans. The app only sends traces, because
Next.js creates no metrics or logs. Requests of the health checks are not traced, because probes hit them every few
seconds.

Traces are sent over OTLP with http to `OTEL_EXPORTER_OTLP_ENDPOINT`. In local development, that is
[Jaeger](https://www.jaegertracing.io), which shows them at http://localhost:16686, see [Local services](../development.md#local-services).
Without a collector, the app sends nothing, and logs no errors.

Deployments send traces to the collector of the ACDH cluster, which is the default of `OTEL_EXPORTER_OTLP_ENDPOINT`.
Set `OTEL_SERVICE_NAME` of each deployment in [`configs/deployments.ts`](../../configs/deployments.ts), which names the app in
the traces.

Spans are sent in batches every few seconds. Next.js exits without waiting for the last batch when the container stops.
