import pino from "pino";

/** Names of fields and headers with credentials, in lowercase. */
const redactedNames = new Set(["password", "authorization", "cookie", "set-cookie", "x-typesense-api-key"]);

const censor = "[redacted]";

/** Objects like sockets refer to large parts of the process. */
const maxDepth = 8;

function hasToJson(value: object): value is { toJSON: () => unknown } {
	return "toJSON" in value && typeof value.toJSON === "function";
}

/** Returns the fields to log for objects whose own properties don't include them. */
function unwrap(value: object): unknown {
	if (Error.isError(value)) {
		const serialized = { ...pino.stdSerializers.err(value) };

		/** `errors` is not enumerable, and pino serializes its items without sanitizing them. */
		if ("errors" in value && Array.isArray(value.errors)) {
			serialized.aggregateErrors = value.errors;
		}

		return serialized;
	}

	if (value instanceof Headers) {
		return Object.fromEntries(value);
	}

	if (value instanceof Request) {
		return { method: value.method, url: value.url, headers: value.headers };
	}

	if (value instanceof Response) {
		return { status: value.status, url: value.url, headers: value.headers };
	}

	if (hasToJson(value)) {
		return value.toJSON();
	}

	return value;
}

function sanitizeValue(value: unknown, ancestors: Array<object>): unknown {
	if (typeof value !== "object" || value == null) {
		return value;
	}

	if (ancestors.includes(value)) {
		return "[circular]";
	}

	if (ancestors.length > maxDepth) {
		return "[truncated]";
	}

	const unwrapped = unwrap(value);

	if (typeof unwrapped !== "object" || unwrapped == null) {
		return unwrapped;
	}

	const path = [...ancestors, value];

	if (Array.isArray(unwrapped)) {
		return unwrapped.map((item) => sanitizeValue(item, path));
	}

	return sanitizeFields(unwrapped, path);
}

function sanitizeFields(fields: object, path: Array<object>): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(fields).map(([name, value]) => [
			name,
			redactedNames.has(name.toLowerCase()) ? censor : sanitizeValue(value, path),
		]),
	);
}

/**
 * Redacts credentials at any depth, and converts errors, headers, requests and responses to plain objects. Redaction in
 * pino only matches fixed paths, and fails on `Headers` and `Request`.
 */
export function sanitize(record: object): Record<string, unknown> {
	return sanitizeFields(record, [record]);
}
