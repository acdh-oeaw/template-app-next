import { assertServerEnv } from "#/lib/env/parse.ts";

export async function register(): Promise<void> {
	assertServerEnv();

	/** The Node.js packages of OpenTelemetry don't run in the edge runtime. */
	if (process.env.NEXT_RUNTIME === "nodejs") {
		const { registerTracing } = await import("#/lib/telemetry/register-tracing.ts");
		registerTracing();
	}
}
