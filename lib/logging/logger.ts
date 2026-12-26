import "server-only";

import { env } from "#/lib/env/server.ts";
import { createLogger } from "#/lib/logging/create-logger.ts";
import { getTraceContext } from "#/lib/telemetry/trace-context.ts";

/** Writes json lines to stdout, which the log collector of the cluster reads. */
export const logger = createLogger({ level: env.LOG_LEVEL, getContext: getTraceContext });

export type { Logger } from "#/lib/logging/create-logger.ts";
