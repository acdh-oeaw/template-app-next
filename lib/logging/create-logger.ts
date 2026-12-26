import { sanitize } from "#/lib/logging/sanitize.ts";

export type LogFields = Record<string, unknown>;

interface Log {
	(message: string): void;
	(fields: LogFields, message: string): void;
}

const severities = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60, silent: Infinity };

type Level = Exclude<keyof typeof severities, "silent">;

export interface Logger extends Record<Level, Log> {
	/** Returns a logger that adds the fields to each record. */
	child: (fields: LogFields) => Logger;
}

interface LoggerOptions {
	level?: keyof typeof severities;
	/** Returns fields to add to each record, when it is logged. */
	getContext?: () => LogFields;
	write?: (line: string) => void;
}

/** Not with `process.stdout`, because Next.js also compiles `instrumentation.ts` for the edge runtime, which lacks it. */
function writeToStdout(line: string): void {
	// oxlint-disable-next-line no-console
	console.log(line);
}

/** Writes each record as a line of json. */
export function createLogger(options: LoggerOptions = {}): Logger {
	const { level: minLevel = "info", getContext, write = writeToStdout } = options;

	function createChild(bindings: LogFields): Logger {
		function createLog(level: Level): Log {
			return (...args: [message: string] | [fields: LogFields, message: string]) => {
				if (severities[level] < severities[minLevel]) {
					return;
				}

				const [fields, message] = args.length === 1 ? [{}, args[0]] : args;
				const record = {
					...sanitize(getContext?.() ?? {}),
					...bindings,
					...sanitize(fields),
					level,
					time: new Date().toISOString(),
					msg: message,
				};

				write(JSON.stringify(record));
			};
		}

		return {
			trace: createLog("trace"),
			debug: createLog("debug"),
			info: createLog("info"),
			warn: createLog("warn"),
			error: createLog("error"),
			fatal: createLog("fatal"),
			child(fields) {
				return createChild({ ...bindings, ...sanitize(fields) });
			},
		};
	}

	return createChild({});
}
