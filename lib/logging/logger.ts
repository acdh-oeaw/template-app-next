import "server-only";

import pino from "pino";

import { env } from "#/lib/env/server.ts";
import { getTraceContext } from "#/lib/telemetry/trace-context.ts";

/** Writes json lines to stdout, which the log collector of the cluster reads. */
export const logger = pino({
	level: env.LOG_LEVEL,
	/** The collector adds the pod, which also identifies the process. */
	base: null,
	timestamp: pino.stdTimeFunctions.isoTime,
	formatters: {
		level(label) {
			return { level: label };
		},
	},
	mixin: getTraceContext,
	redact: {
		paths: [
			"password",
			"*.password",
			"headers.authorization",
			"headers.cookie",
			"*.headers.authorization",
			"*.headers.cookie",
		],
		censor: "[redacted]",
	},
});

export type Logger = typeof logger;
