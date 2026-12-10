import type { Instrumentation } from "next";

import { assertServerEnv } from "#/lib/env/parse.ts";
import { logger } from "#/lib/logging/logger.ts";
import { registerTracing } from "#/lib/telemetry/register-tracing.ts";

export function register(): void {
	assertServerEnv();
	registerTracing();
}

/** Next.js also logs these errors with `console.error`, but not as json, and without the route. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
	logger.error(
		{
			err: error,
			request: { method: request.method, path: request.path },
			route: { path: context.routePath, type: context.routeType, renderSource: context.renderSource },
		},
		"Request failed",
	);
};
