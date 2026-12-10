/* oxlint-disable no-console -- replaces the methods of `console`. */

import { format } from "node:util";

type LogMethod = (record: Record<string, unknown>, message: string) => void;

export interface ConsoleLogger {
	debug: LogMethod;
	error: LogMethod;
	info: LogMethod;
	warn: LogMethod;
}

/**
 * Next.js and libraries log with `console`, which prints errors over many lines, so that the log collector splits them
 * into separate records.
 */
export function redirectConsole(logger: ConsoleLogger): void {
	console.debug = createLogFunction(logger.debug.bind(logger));
	console.error = createLogFunction(logger.error.bind(logger));
	console.info = createLogFunction(logger.info.bind(logger));
	console.log = createLogFunction(logger.info.bind(logger));
	console.trace = createLogFunction(logger.debug.bind(logger));
	console.warn = createLogFunction(logger.warn.bind(logger));
}

function createLogFunction(log: LogMethod) {
	return (...args: Array<unknown>): void => {
		const error = args.find((arg) => Error.isError(arg));
		const rest = args.filter((arg) => arg !== error);
		const text = format(...rest);
		/** Next.js passes a marker like `⨯` before an error. */
		const message = error != null && !/[\p{L}\p{N}]/u.test(text) ? error.message : text;

		log(error == null ? {} : { err: error }, message);
	};
}
