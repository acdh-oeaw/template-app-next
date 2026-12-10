/* oxlint-disable no-console -- tests the methods of `console`. */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import { type ConsoleLogger, redirectConsole } from "#/lib/logging/console.ts";

const methods = ["debug", "error", "info", "log", "trace", "warn"] as const;

describe("redirectConsole", () => {
	let original: Pick<Console, (typeof methods)[number]>;
	let records: Array<{ level: string; record: Record<string, unknown>; message: string }>;

	beforeEach(() => {
		original = Object.fromEntries(methods.map((method) => [method, console[method]])) as typeof original;
		records = [];

		const logger = Object.fromEntries(
			(["debug", "error", "info", "warn"] as const).map((level) => [
				level,
				(record: Record<string, unknown>, message: string) => {
					records.push({ level, record, message });
				},
			]),
		) as unknown as ConsoleLogger;

		redirectConsole(logger);
	});

	afterEach(() => {
		Object.assign(console, original);
	});

	test("formats arguments into the message", () => {
		console.log("%s of %d", "page", 3, { id: 1 });

		expect(records).toStrictEqual([{ level: "info", record: {}, message: "page of 3 { id: 1 }" }]);
	});

	test("logs an error as `err`, with its message", () => {
		const error = new Error("Failed");
		console.error(error);

		expect(records).toStrictEqual([{ level: "error", record: { err: error }, message: "Failed" }]);
	});

	test("keeps the other arguments of an error as the message", () => {
		const error = new Error("Failed");
		console.error("Failed to prepare server", error);

		expect(records).toStrictEqual([{ level: "error", record: { err: error }, message: "Failed to prepare server" }]);
	});

	test("uses the message of an error after a marker", () => {
		const error = new Error("Failed");
		console.error("⨯", error);

		expect(records).toStrictEqual([{ level: "error", record: { err: error }, message: "Failed" }]);
	});

	test("maps each method to a level", () => {
		for (const method of methods) {
			console[method]("message");
		}

		expect(records.map((record) => record.level)).toStrictEqual(["debug", "error", "info", "info", "debug", "warn"]);
	});
});
