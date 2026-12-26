import { describe, expect, test } from "bun:test";

import { createLogger, type Logger } from "#/lib/logging/create-logger.ts";
import { HttpError } from "#/lib/request/errors.ts";

/** Returns the record that the callback logs. */
function capture(callback: (logger: Logger) => void): unknown {
	const lines: Array<string> = [];

	callback(
		createLogger({
			write(line) {
				lines.push(line);
			},
		}),
	);

	return JSON.parse(lines.join(""));
}

function log(fields: Record<string, unknown>): unknown {
	return capture((logger) => {
		logger.error(fields, "Failed");
	});
}

const credentials = {
	authorization: "Bearer secret",
	cookie: "session=secret",
	"set-cookie": "session=secret",
	"x-typesense-api-key": "secret",
};

const redacted = {
	authorization: "[redacted]",
	cookie: "[redacted]",
	"set-cookie": "[redacted]",
	"x-typesense-api-key": "[redacted]",
};

describe("createLogger", () => {
	test("keeps the details of an http error, without credentials", () => {
		const response = new Response(null, {
			status: 500,
			headers: { ...credentials, "retry-after": "10" },
		});
		const error = new HttpError({ method: "GET", url: "https://example.com/api", body: "Failed", response });

		expect(log({ err: error })).toMatchObject({
			level: "error",
			err: {
				type: "HttpError",
				message: error.message,
				stack: expect.stringContaining("HttpError") as unknown,
				url: "https://example.com/api",
				status: 500,
				headers: { ...redacted, "retry-after": "10" },
			},
		});
		/** The error itself is not changed. */
		expect(error.headers.get("set-cookie")).toBe("session=secret");
	});

	test("redacts credentials in fields", () => {
		expect(
			log({ password: "secret", headers: credentials, request: { headers: credentials, password: "secret" } }),
		).toMatchObject({
			password: "[redacted]",
			headers: redacted,
			request: { headers: redacted, password: "[redacted]" },
		});
	});

	test("keeps the details of errors in an aggregate error", () => {
		const response = new Response(null, { status: 500, headers: credentials });
		const error = new HttpError({ method: "GET", url: "https://example.com/api", body: "", response });

		expect(log({ err: new AggregateError([error], "All failed") })).toMatchObject({
			err: {
				type: "AggregateError",
				message: "All failed",
				errors: [{ type: "HttpError", message: error.message, status: 500, headers: redacted }],
			},
		});
	});

	test("includes the cause of an error", () => {
		const error = new Error("Outer", { cause: new Error("Inner") });

		expect(log({ err: error })).toMatchObject({
			err: { type: "Error", message: "Outer", cause: { type: "Error", message: "Inner" } },
		});
	});

	test("logs requests and responses without credentials", () => {
		const url = "https://example.com/api";

		expect(
			log({
				request: new Request(url, { headers: { "x-typesense-api-key": "secret", accept: "text/html" } }),
				response: new Response(null, { status: 404, headers: { "set-cookie": "session=secret" } }),
			}),
		).toMatchObject({
			request: { method: "GET", url, headers: { "x-typesense-api-key": "[redacted]", accept: "text/html" } },
			response: { status: 404, headers: { "set-cookie": "[redacted]" } },
		});
	});

	test("redacts credentials at any depth and in any case", () => {
		expect(log({ a: { b: [{ headers: { Authorization: "secret" }, password: "secret" }] } })).toMatchObject({
			a: { b: [{ headers: { Authorization: "[redacted]" }, password: "[redacted]" }] },
		});
	});

	test("logs circular references, dates and urls", () => {
		const node: Record<string, unknown> = { id: 1 };
		node.self = node;
		const date = new Date(0);
		const url = new URL("https://example.com/");

		expect(log({ node, date, url, again: date })).toMatchObject({
			node: { id: 1, self: "[circular]" },
			date: date.toJSON(),
			url: url.href,
			again: date.toJSON(),
		});
	});

	test("sanitizes the bindings of child loggers and their children", () => {
		const request = new Request("https://example.com/api", { headers: { "x-typesense-api-key": "secret" } });
		const error = new Error("Inner");

		expect(
			capture((logger) => {
				logger
					.child({ request, password: "secret" })
					.child({ a: { headers: new Headers(credentials) } })
					.child({ err: error })
					.info({ cookie: "secret" }, "Done");
			}),
		).toMatchObject({
			level: "info",
			request: { method: "GET", headers: { "x-typesense-api-key": "[redacted]" } },
			password: "[redacted]",
			a: { headers: { "x-typesense-api-key": "[redacted]" } },
			err: { type: "Error", message: "Inner" },
			cookie: "[redacted]",
			msg: "Done",
		});
	});

	test("logs the other fields when a field cannot be read", () => {
		const fields = {
			id: 1,
			get broken() {
				throw new Error("Getter");
			},
		};
		const error = Object.defineProperty(new Error("Original"), "broken", {
			enumerable: true,
			get() {
				throw new Error("Getter");
			},
		});
		const invalid = {
			toJSON() {
				throw new Error("toJSON");
			},
		};

		expect(
			capture((logger) => {
				logger.child({ child: fields }).error({ id: 1, invalid, nested: [fields], err: error }, "Failed");
			}),
		).toMatchObject({
			id: 1,
			child: { id: 1, broken: "[unserializable]" },
			invalid: "[unserializable]",
			nested: [{ id: 1, broken: "[unserializable]" }],
			err: { message: "Original", broken: "[unserializable]" },
			msg: "Failed",
		});

		expect(
			capture((logger) => {
				logger.error(fields, "Failed");
			}),
		).toMatchObject({ id: 1, broken: "[unserializable]", msg: "Failed" });
	});

	test("only logs records of the level and above", () => {
		const lines: Array<string> = [];
		const logger = createLogger({
			level: "warn",
			write(line) {
				lines.push(line);
			},
		});

		logger.info("Info");
		logger.child({ a: 1 }).debug("Debug");
		logger.warn("Warn");
		logger.child({ a: 1 }).error("Error");

		expect(lines).toHaveLength(2);
	});
});
