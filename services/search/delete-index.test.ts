import { expect, test } from "bun:test";

import { deleteIndex } from "#/services/search/delete-index.ts";

function createClient(collections: Array<string>, aliases: Record<string, string>) {
	const state = { collections: new Set(collections), aliases: new Map(Object.entries(aliases)) };

	const client = {
		aliases: {
			retrieve: (name: string) => Promise.resolve(state.aliases.get(name) ?? null),
			delete: (name: string) => {
				if (!state.aliases.delete(name)) {
					throw new Error(`No alias ${name}`);
				}

				return Promise.resolve();
			},
		},
		collections: {
			list: () =>
				Promise.resolve(
					Array.from(state.collections, (name) => {
						return { name, numDocuments: 0, createdAt: new Date(0), metadata: {} };
					}),
				),
			delete: (name: string) => {
				state.collections.delete(name);

				return Promise.resolve();
			},
		},
	};

	return { client, state };
}

test("deletes the alias and its collections, but not those of other deployments", async () => {
	const { client, state } = createClient(["app-pr-1_1", "app-pr-1_2", "app-pr-12_1", "app-pr-1_1_1", "app_1"], {
		"app-pr-1": "app-pr-1_2",
		"app-pr-12": "app-pr-12_1",
	});

	await expect(deleteIndex("app-pr-1", { client })).resolves.toStrictEqual(["app-pr-1_1", "app-pr-1_2"]);
	expect(Array.from(state.collections)).toStrictEqual(["app-pr-12_1", "app-pr-1_1_1", "app_1"]);
	expect(Array.from(state.aliases.keys())).toStrictEqual(["app-pr-12"]);
});

test("does nothing when nothing was indexed", async () => {
	const { client } = createClient([], {});

	await expect(deleteIndex("app-pr-1", { client })).resolves.toStrictEqual([]);
});
