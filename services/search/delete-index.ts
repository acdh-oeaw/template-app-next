import type { TypesenseIndexClient } from "@acdh-oeaw/typesense-lib";

interface DeleteIndexDependencies {
	client: {
		aliases: Pick<TypesenseIndexClient["aliases"], "delete" | "retrieve">;
		collections: Pick<TypesenseIndexClient["collections"], "delete" | "list">;
	};
}

/** Deletes the alias, and the collections that `indexDocuments()` created for it. Returns their names. */
export async function deleteIndex(alias: string, { client }: DeleteIndexDependencies): Promise<Array<string>> {
	const prefix = `${alias}_`;
	const names = (await client.collections.list())
		.map(({ name }) => name)
		/** Not only by prefix, because the api key can have access to collections of other deployments. */
		.filter((name) => name.startsWith(prefix) && /^\d+$/.test(name.slice(prefix.length)));

	if ((await client.aliases.retrieve(alias)) != null) {
		await client.aliases.delete(alias);
	}

	await Promise.all(names.map((name) => client.collections.delete(name)));

	return names;
}
