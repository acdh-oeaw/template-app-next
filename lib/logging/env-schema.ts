import * as v from "valibot";

export const loggingEnvEntries = {
	LOG_LEVEL: v.optional(
		v.pipe(
			v.picklist(["fatal", "error", "warn", "info", "debug", "trace", "silent"]),
			v.description("Lowest level of the server logs that the app writes to stdout."),
		),
		"info",
	),
} satisfies v.ObjectEntries;
