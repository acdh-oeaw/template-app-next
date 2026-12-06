import { describe, expect, test } from "bun:test";

import { createTypesenseAdminClient, isTypesenseHealthy } from "#/lib/typesense/admin-client.ts";
import { createFakeFetch, json } from "#/lib/typesense/fake-fetch.ts";

describe("keys", () => {
	test("creates a key that expires", async () => {
		const { fetch, calls } = createFakeFetch([json({ id: 1, value: "secret" })]);
		const client = createTypesenseAdminClient({ url: "http://typesense", apiKey: "admin", fetch });

		const key = await client.keys.create({
			description: "search",
			actions: ["documents:search"],
			collections: ["places"],
			expiresAt: new Date("2030-01-01T00:00:00Z"),
		});

		expect(key).toStrictEqual({ id: 1, value: "secret" });
		expect(JSON.parse(calls[0]!.body!)).toStrictEqual({
			description: "search",
			actions: ["documents:search"],
			collections: ["places"],
			expires_at: 1_893_456_000,
		});
	});

	test("lists keys, without an expiry for those that don't expire", async () => {
		const key = { id: 1, description: "search", actions: ["documents:search"], collections: ["places"] };
		const { fetch } = createFakeFetch([
			json({
				keys: [
					{ ...key, value_prefix: "abcd", expires_at: 64_723_363_199 },
					{ ...key, id: 2, value_prefix: "efgh", expires_at: 1_893_456_000 },
				],
			}),
		]);
		const client = createTypesenseAdminClient({ url: "http://typesense", apiKey: "admin", fetch });

		const keys = await client.keys.list();

		expect(keys).toStrictEqual([
			{ ...key, valuePrefix: "abcd", expiresAt: null },
			{ ...key, id: 2, valuePrefix: "efgh", expiresAt: new Date("2030-01-01T00:00:00Z") },
		]);
	});
});

describe("synonymSets", () => {
	test("returns `null` for a set that does not exist", async () => {
		const { fetch } = createFakeFetch([json({ message: "Not Found" }, 404)]);
		const client = createTypesenseAdminClient({ url: "http://typesense", apiKey: "admin", fetch });

		const missing = await client.synonymSets.retrieve("missing");

		expect(missing).toBeNull();
	});

	test("leaves out empty roots and locales", async () => {
		const { fetch } = createFakeFetch([
			json({ name: "places", items: [{ id: "wien", synonyms: ["wien", "vienna"], root: "", locale: "" }] }),
		]);
		const client = createTypesenseAdminClient({ url: "http://typesense", apiKey: "admin", fetch });

		const set = await client.synonymSets.retrieve("places");

		expect(set).toStrictEqual({
			name: "places",
			items: [{ id: "wien", synonyms: ["wien", "vienna"] }],
		});
	});
});

describe("isTypesenseHealthy", () => {
	test("is healthy when Typesense says so", async () => {
		const { fetch } = createFakeFetch([json({ ok: true })]);

		const isHealthy = await isTypesenseHealthy({ url: "http://typesense", fetch });

		expect(isHealthy).toBe(true);
	});

	test("is not healthy when Typesense is not ready or unreachable", async () => {
		const { fetch } = createFakeFetch([json({ ok: false }, 503)]);

		const isReady = await isTypesenseHealthy({ url: "http://typesense", fetch });
		const isReachable = await isTypesenseHealthy({ url: "http://localhost:1" });

		expect(isReady).toBe(false);
		expect(isReachable).toBe(false);
	});
});
