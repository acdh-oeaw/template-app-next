import { assertServerEnv } from "#/lib/env/parse.ts";
import { redirectConsole } from "#/lib/logging/console.ts";
import { logger } from "#/lib/logging/logger.ts";
import { registerTracing } from "#/lib/telemetry/register-tracing.ts";

export function register(): void {
	assertServerEnv();
	registerTracing();

	/** `next dev` keeps its readable output. */
	if (process.env.NODE_ENV === "production") {
		redirectConsole(logger);
	}
}
