import * as v from "valibot";

import { request } from "#/lib/request/request.ts";
import {
	type Collection,
	type DocumentInputOf,
	type FieldSelection,
	getCollectionSchema,
	type HitDocument,
	type IncludeField,
	selectDocumentSchema,
} from "#/lib/typesense/collection.ts";
import { type ImportFailure, isNotFound, mapErrors, TypesenseImportError } from "#/lib/typesense/errors.ts";
import { buildFilter, type Condition, type FilterBuilder } from "#/lib/typesense/filter.ts";
import { type ClientOptions, createEndpoint, createHeaders, segment } from "#/lib/typesense/http.ts";

export interface CollectionInfo {
	name: string;
	numDocuments: number;
	createdAt: Date;
}

export interface Alias {
	name: string;
	collectionName: string;
}

export interface ImportOptions {
	/** `create` fails for documents with an existing id, `upsert` replaces them. The default is `create`. */
	action?: "create" | "upsert";
	/** Documents for each request. The default is 1000. */
	batchSize?: number;
}

/**
 * Needs an api key with the actions of the methods it calls, like `collections:create` and `documents:import`. Services
 * depend on the parts they use, so that tests can pass a fake.
 */
export interface TypesenseIndexClient {
	collections: {
		/** Throws a `TypesenseConflictError` when a collection with the name exists. */
		create: (name: string, collection: Collection) => Promise<void>;
		retrieve: (name: string) => Promise<CollectionInfo | null>;
		/** The collections that the api key has access to. */
		list: () => Promise<Array<CollectionInfo>>;
		delete: (name: string) => Promise<void>;
	};
	aliases: {
		/** The name of the collection that the alias points to. */
		retrieve: (name: string) => Promise<string | null>;
		list: () => Promise<Array<Alias>>;
		/** Creates the alias, or switches it to another collection. */
		upsert: (name: string, collectionName: string) => Promise<void>;
		delete: (name: string) => Promise<void>;
	};
	documents: {
		/**
		 * Imports the documents in batches, so that large datasets don't need to fit into memory, like from an async
		 * generator that reads a database. Throws a `TypesenseImportError` after the first batch with failures.
		 */
		import: <TCollection extends Collection>(
			collection: TCollection,
			name: string,
			documents: Iterable<DocumentInputOf<TCollection>> | AsyncIterable<DocumentInputOf<TCollection>>,
			options?: ImportOptions,
		) => Promise<{ count: number }>;
		upsert: <TCollection extends Collection>(
			collection: TCollection,
			name: string,
			document: DocumentInputOf<TCollection>,
		) => Promise<void>;
		delete: (name: string, id: string) => Promise<void>;
		/** Deletes the documents that match the filter, and returns how many. */
		deleteByFilter: <TCollection extends Collection>(
			collection: TCollection,
			name: string,
			filterBy: (f: FilterBuilder<TCollection["fields"]>) => Condition,
		) => Promise<number>;
		/**
		 * All documents, validated with the document schema, so with its output. With `includeFields`, only those top-level
		 * fields and `id`, like the ids for a sitemap.
		 */
		export: <TCollection extends Collection, const TInclude extends IncludeField<TCollection> = never>(
			collection: TCollection,
			name: string,
			options?: { includeFields?: ReadonlyArray<TInclude> },
		) => Promise<Array<HitDocument<TCollection, FieldSelection<never, TInclude>>>>;
	};
}

const collectionInfoSchema = v.pipe(
	v.object({ name: v.string(), num_documents: v.number(), created_at: v.number() }),
	v.transform(({ name, num_documents, created_at }): CollectionInfo => {
		return { name, numDocuments: num_documents, createdAt: new Date(created_at * 1000) };
	}),
);

const aliasSchema = v.pipe(
	v.object({ name: v.string(), collection_name: v.string() }),
	v.transform(({ name, collection_name }): Alias => {
		return { name, collectionName: collection_name };
	}),
);

const importResultSchema = v.object({
	success: v.boolean(),
	id: v.optional(v.string()),
	error: v.optional(v.string()),
});

async function* batch<T>(items: Iterable<T> | AsyncIterable<T>, size: number): AsyncGenerator<Array<T>> {
	let current: Array<T> = [];

	for await (const item of items) {
		current.push(item);

		if (current.length >= size) {
			yield current;
			current = [];
		}
	}

	if (current.length > 0) {
		yield current;
	}
}

function parseLines(text: string): Array<unknown> {
	return text
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line) as unknown);
}

/** @see {@link https://typesense.org/docs/latest/api/} */
export function createTypesenseIndexClient(options: ClientOptions): TypesenseIndexClient {
	const { apiKey, fetch } = options;

	const endpoint = createEndpoint(options.url);
	const headers = createHeaders(apiKey);

	async function importBatch(name: string, documents: ReadonlyArray<unknown>, action: string): Promise<void> {
		const { data } = await mapErrors(
			request(endpoint(`/collections/${segment(name)}/documents/import`, { action, return_id: true }), {
				method: "post",
				fetch,
				headers: { ...headers, "content-type": "text/plain" },
				body: documents.map((document) => JSON.stringify(document)).join("\n"),
				responseType: "text",
				timeout: 60_000,
			}),
			name,
		);

		/** Responds with 200 and one result for each document, also when documents fail. */
		const failures = parseLines(data)
			.map((line) => v.parse(importResultSchema, line))
			.filter((result) => !result.success)
			.map(({ id, error }): ImportFailure => {
				return { id, error: error ?? "Unknown error" };
			});

		if (failures.length > 0) {
			throw new TypesenseImportError(name, failures);
		}
	}

	return {
		collections: {
			async create(name, collection) {
				await mapErrors(
					request(endpoint("/collections"), {
						method: "post",
						fetch,
						headers,
						json: getCollectionSchema(name, collection),
						responseType: "void",
					}),
				);
			},

			async retrieve(name) {
				try {
					const { data } = await request(endpoint(`/collections/${segment(name)}`, { exclude_fields: "fields" }), {
						fetch,
						headers,
						responseType: "json",
						schema: collectionInfoSchema,
					});

					return data;
				} catch (error) {
					if (isNotFound(error)) {
						return null;
					}

					throw error;
				}
			},

			async list() {
				const { data } = await request(endpoint("/collections", { exclude_fields: "fields" }), {
					fetch,
					headers,
					responseType: "json",
					schema: v.array(collectionInfoSchema),
				});

				return data;
			},

			async delete(name) {
				await mapErrors(
					request(endpoint(`/collections/${segment(name)}`), {
						method: "delete",
						fetch,
						headers,
						responseType: "void",
					}),
					name,
				);
			},
		},

		aliases: {
			async retrieve(name) {
				try {
					const { data } = await request(endpoint(`/aliases/${segment(name)}`), {
						fetch,
						headers,
						responseType: "json",
						schema: aliasSchema,
					});

					return data.collectionName;
				} catch (error) {
					if (isNotFound(error)) {
						return null;
					}

					throw error;
				}
			},

			async list() {
				const { data } = await request(endpoint("/aliases"), {
					fetch,
					headers,
					responseType: "json",
					schema: v.object({ aliases: v.array(aliasSchema) }),
				});

				return data.aliases;
			},

			async upsert(name, collectionName) {
				await request(endpoint(`/aliases/${segment(name)}`), {
					method: "put",
					fetch,
					headers,
					json: { collection_name: collectionName },
					responseType: "void",
				});
			},

			async delete(name) {
				await request(endpoint(`/aliases/${segment(name)}`), {
					method: "delete",
					fetch,
					headers,
					responseType: "void",
				});
			},
		},

		documents: {
			async import(_collection, name, documents, importOptions = {}) {
				const { action = "create", batchSize = 1000 } = importOptions;

				let count = 0;

				for await (const documentsBatch of batch(documents, batchSize)) {
					await importBatch(name, documentsBatch, action);
					count += documentsBatch.length;
				}

				return { count };
			},

			async upsert(_collection, name, document) {
				await mapErrors(
					request(endpoint(`/collections/${segment(name)}/documents`, { action: "upsert" }), {
						method: "post",
						fetch,
						headers,
						json: document,
						responseType: "void",
					}),
					name,
				);
			},

			async delete(name, id) {
				await mapErrors(
					request(endpoint(`/collections/${segment(name)}/documents/${segment(id)}`), {
						method: "delete",
						fetch,
						headers,
						responseType: "void",
					}),
					name,
				);
			},

			async deleteByFilter(_collection, name, filterBy) {
				const filter = buildFilter(filterBy);

				/** Typesense requires a filter, and deleting all documents is better done by deleting the collection. */
				if (filter == null) {
					throw new Error("Cannot delete documents without a filter.");
				}

				const { data } = await mapErrors(
					request(endpoint(`/collections/${segment(name)}/documents`, { filter_by: filter }), {
						method: "delete",
						fetch,
						headers,
						responseType: "json",
						schema: v.object({ num_deleted: v.number() }),
					}),
					name,
				);

				return data.num_deleted;
			},

			async export(collection, name, exportOptions = {}) {
				const includeFields = exportOptions.includeFields ?? [];
				const documentSchema = selectDocumentSchema(collection, { includeFields });
				const parameters =
					includeFields.length > 0 ? { include_fields: [...new Set(["id", ...includeFields])].join(",") } : {};

				const { data } = await mapErrors(
					request(endpoint(`/collections/${segment(name)}/documents/export`, parameters), {
						fetch,
						headers,
						responseType: "text",
						timeout: 60_000,
					}),
					name,
				);

				/** The types pick the included fields, which the schema validates. */
				return parseLines(data).map((line) => v.parse(documentSchema, line)) as Array<
					HitDocument<typeof collection, FieldSelection<never, (typeof includeFields)[number]>>
				>;
			},
		},
	};
}
