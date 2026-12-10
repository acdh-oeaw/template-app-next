import { assertServerEnv } from "#/lib/env/parse.ts";
import { registerTracing } from "#/lib/telemetry/register-tracing.ts";

export function register(): void {
	assertServerEnv();
	registerTracing();
}
