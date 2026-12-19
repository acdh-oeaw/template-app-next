import pino, {
	type Bindings,
	type ChildLoggerOptions,
	type DestinationStream,
	type Logger,
	type LoggerOptions,
} from "pino";

import { sanitize } from "#/lib/logging/sanitize.ts";

type Options = Pick<LoggerOptions, "level" | "mixin">;

/**
 * Redacts credentials with `sanitize()` instead of the `redact` option, which fails on objects like `Request`.
 *
 * @see {@link https://github.com/pinojs/redact/issues/33}
 */
export function createLogger(options: Options = {}, destination?: DestinationStream): Logger {
	const logger = pino(
		{
			...options,
			/** The collector adds the pod, which also identifies the process. */
			base: null,
			timestamp: pino.stdTimeFunctions.isoTime,
			formatters: {
				level(label) {
					return { level: label };
				},
				bindings: sanitize,
				log: sanitize,
			},
			/** `sanitize()` already serializes errors. */
			serializers: { err: (error: unknown) => error },
		},
		destination,
	);

	/** Pino resets `formatters.bindings` for child loggers. They inherit this method, so it also covers their children. */
	// oxlint-disable-next-line typescript/unbound-method -- called with the `this` of the overriding method
	const child = logger.child;
	logger.child = function createChild<CustomLevels extends string = never>(
		this: unknown,
		bindings: Bindings,
		childOptions?: ChildLoggerOptions<CustomLevels>,
	) {
		return Reflect.apply(child, this, [
			bindings,
			{ ...childOptions, formatters: { bindings: sanitize, ...childOptions?.formatters } },
		]) as Logger<CustomLevels>;
	};

	return logger;
}
