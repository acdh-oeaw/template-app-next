# Logging

Server code logs with `logger` from [`lib/logging/logger.ts`](../lib/logging/logger.ts), like
`logger.warn({ id }, "Record not found")`. Log an error as `err`, like `logger.error({ err: error }, "…")`, which also
logs its `cause`. `logger.child({ id })` returns a logger that adds the fields to each record. Services receive the
logger in their dependencies, like other clients. `LOG_LEVEL` sets the lowest level that is logged.

The app writes each log record as one line of json to stdout, which the log collector of the ACDH cluster reads. A record
logged during a request includes the `trace_id` and `span_id` of the request, so that the collector links it to its
trace, see [OpenTelemetry](features/opentelemetry.md). Credentials are redacted at any depth, like `password` fields, and
`authorization` and `cookie` headers. Add other names in [`lib/logging/sanitize.ts`](../lib/logging/sanitize.ts), which
also makes `Headers`, `Request` and `Response` loggable.

`onRequestError` in [`instrumentation.ts`](../instrumentation.ts) logs the errors that reach Next.js, in pages, route
handlers, server actions and the proxy, with the route and the `digest` that the error page shows to the user.
`createServerAction()` logs the unexpected errors that it catches. Next.js also prints these errors with `console.error`,
over many lines, which the collector stores as separate records: search for the records of the logger instead. An
error in a page can be reported twice.

`next dev` prints records of the logger as json. Pipe them through [pino-pretty](https://github.com/pinojs/pino-pretty),
which reads the same format, like `bun run dev | bunx pino-pretty`.
