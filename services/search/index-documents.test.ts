import { describe, expect, test } from "bun:test";

import { indexDocuments } from "#/services/search/index-documents.ts";

interface FakeServer {
	collections: Map<string, ReadonlyArray<{ id: string }>>;
	aliases: Map<string, string>;
}

type FakeClient = Parameters<typeof indexDocuments>[1]["client"];

interface FakeOverrides {
	import?: () => Promise<{ count: number }>;
	delete?: () => Promise<void>;
	upsertAlias?: (alias: string, collection: string) => Promise<void>;
}

function createFakeClient(server: FakeServer, overrides: FakeOverrides = {}): FakeClient {
	return {
		collections: {
			create: (name) => {
				server.collections.set(name, []);
				return Promise.resolve();
			},
			delete:
				overrides.delete ??
				((name) => {
					server.collections.delete(name);
					return Promise.resolve();
				}),
			list: () =>
				Promise.resolve(
					Array.from(server.collections.keys(), (name) => {
						return { name, numDocuments: 0, createdAt: new Date(0) };
					}),
				),
		},
		aliases: {
			upsert:
				overrides.upsertAlias ??
				((alias, collection) => {
					server.aliases.set(alias, collection);
					return Promise.resolve();
				}),
		},
		documents: {
			import:
				overrides.import ??
				(async (_collection, name, documents) => {
					const imported = await Array.fromAsync(documents);
					server.collections.set(name, imported);
					return { count: imported.length };
				}),
		},
	};
}

function createFakeServer(collections: ReadonlyArray<string> = [], aliases: Array<[string, string]> = []): FakeServer {
	return { collections: new Map(collections.map((name) => [name, []])), aliases: new Map(aliases) };
}

const documents = [{ id: "1", title: "Vienna", body: "A city." }];

describe("indexDocuments", () => {
	test("switches the alias to a new collection", async () => {
		const server = createFakeServer();

		await indexDocuments(documents, { client: createFakeClient(server), collection: "app", now: 2 });

		expect(server.aliases.get("app")).toBe("app_2");
		expect(server.collections.get("app_2")).toStrictEqual(documents);
	});

	test("only deletes previous collections of the alias", async () => {
		const others = ["app-development_1", "app_3", "app_1_backup", "other_1"];
		const server = createFakeServer(["app_1", ...others], [["app", "app_1"]]);

		await indexDocuments(documents, { client: createFakeClient(server), collection: "app", now: 2 });

		expect(Array.from(server.collections.keys())).toStrictEqual([...others, "app_2"]);
	});

	test("keeps the previous collection when the import fails", async () => {
		const server = createFakeServer(["app_1"], [["app", "app_1"]]);
		const error = new Error("Import failed");
		const client = createFakeClient(server, { import: () => Promise.reject(error) });

		const reason: unknown = await indexDocuments(documents, { client, collection: "app", now: 2 }).catch(
			(error: unknown) => error,
		);

		expect(reason).toBe(error);
		expect(server.aliases.get("app")).toBe("app_1");
		expect(Array.from(server.collections.keys())).toStrictEqual(["app_1"]);
	});

	test("reports the import error when deleting the new collection fails as well", async () => {
		const error = new Error("Import failed");
		const client = createFakeClient(createFakeServer(), {
			import: () => Promise.reject(error),
			delete: () => Promise.reject(new Error("Delete failed")),
		});

		const reason: unknown = await indexDocuments(documents, { client, collection: "app", now: 2 }).catch(
			(error: unknown) => error,
		);

		expect(reason).toBe(error);
	});

	test("keeps both collections when it is unknown whether the alias was switched", async () => {
		const server = createFakeServer(["app_1"], [["app", "app_1"]]);
		const error = new Error("Request timed out");
		const client = createFakeClient(server, {
			upsertAlias: (alias, collection) => {
				server.aliases.set(alias, collection);
				return Promise.reject(error);
			},
		});

		const reason: unknown = await indexDocuments(documents, { client, collection: "app", now: 2 }).catch(
			(error: unknown) => error,
		);

		expect(reason).toBe(error);
		expect(Array.from(server.collections.keys())).toStrictEqual(["app_1", "app_2"]);
	});

	test("rejects a collection that hides the alias", async () => {
		const server = createFakeServer(["app"]);

		const reason: unknown = await indexDocuments(documents, {
			client: createFakeClient(server),
			collection: "app",
			now: 2,
		}).catch((error: unknown) => error);

		expect(reason).toBeInstanceOf(Error);
		expect(Array.from(server.collections.keys())).toStrictEqual(["app"]);
	});
});
