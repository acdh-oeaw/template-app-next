import * as v from "valibot";

import { RequestError } from "#/lib/request/errors.ts";
import { request } from "#/lib/request/request.ts";
import { isNotFound } from "#/lib/typesense/errors.ts";
import { type ClientOptions, createEndpoint, createHeaders, segment } from "#/lib/typesense/http.ts";

/**
 * Like `documents:search`, or `*` for all actions.
 *
 * @see {@link https://typesense.org/docs/latest/api/api-keys.html#sample-actions}
 */
export type ApiKeyAction = "*" | `${string}:${string}`;

export interface ApiKeyInput {
	description: string;
	actions: ReadonlyArray<ApiKeyAction>;
	/** Names or regular expressions, like `app(_[0-9]+)?`, or `*` for all collections. */
	collections: ReadonlyArray<string>;
	expiresAt?: Date;
}

export interface ApiKeyInfo {
	id: number;
	description: string;
	actions: Array<string>;
	collections: Array<string>;
	/** The first characters of the key, because Typesense only returns all of it when the key is created. */
	valuePrefix: string;
	expiresAt: Date | null;
}

export interface SynonymItem {
	id: string;
	/** Words that are equivalent, or with a `root`, words that a search for the root also finds. */
	synonyms: ReadonlyArray<string>;
	root?: string;
	locale?: string;
}

export interface SynonymSet {
	name: string;
	items: Array<SynonymItem>;
}

/**
 * Needs the admin key, so only use it in scripts, never in the app.
 *
 * @see {@link https://typesense.org/docs/latest/api/}
 */
export interface TypesenseAdminClient {
	keys: {
		/** Returns the value of the key, which Typesense does not return again. */
		create: (input: ApiKeyInput) => Promise<{ id: number; value: string }>;
		list: () => Promise<Array<ApiKeyInfo>>;
		delete: (id: number) => Promise<void>;
	};
	/** Collections use the synonym sets that `synonymSets` of their definition names. */
	synonymSets: {
		retrieve: (name: string) => Promise<SynonymSet | null>;
		list: () => Promise<Array<SynonymSet>>;
		/** Creates the set, or replaces its items. */
		upsert: (name: string, items: ReadonlyArray<SynonymItem>) => Promise<void>;
		delete: (name: string) => Promise<void>;
	};
}

/** Typesense returns `expires_at` far in the future for keys that don't expire. */
const neverExpires = 64_723_363_199;

const apiKeyInfoSchema = v.pipe(
	v.object({
		id: v.number(),
		description: v.optional(v.string(), ""),
		actions: v.array(v.string()),
		collections: v.array(v.string()),
		value_prefix: v.string(),
		expires_at: v.optional(v.number()),
	}),
	v.transform(({ id, description, actions, collections, value_prefix, expires_at }): ApiKeyInfo => {
		return {
			id,
			description,
			actions,
			collections,
			valuePrefix: value_prefix,
			expiresAt: expires_at == null || expires_at >= neverExpires ? null : new Date(expires_at * 1000),
		};
	}),
);

const synonymItemSchema = v.pipe(
	v.object({
		id: v.string(),
		synonyms: v.array(v.string()),
		root: v.optional(v.string()),
		locale: v.optional(v.string()),
	}),
	v.transform(({ id, synonyms, root, locale }): SynonymItem => {
		return {
			id,
			synonyms,
			...(root != null && root !== "" && { root }),
			...(locale != null && locale !== "" && { locale }),
		};
	}),
);

const synonymSetSchema = v.object({ name: v.string(), items: v.array(synonymItemSchema) });

export function createTypesenseAdminClient(options: ClientOptions): TypesenseAdminClient {
	const { apiKey, fetch } = options;

	const endpoint = createEndpoint(options.url);
	const headers = createHeaders(apiKey);

	return {
		keys: {
			async create(input) {
				const { data } = await request(endpoint("/keys"), {
					method: "post",
					fetch,
					headers,
					json: {
						description: input.description,
						actions: input.actions,
						collections: input.collections,
						...(input.expiresAt != null && { expires_at: Math.floor(input.expiresAt.getTime() / 1000) }),
					},
					responseType: "json",
					schema: v.object({ id: v.number(), value: v.string() }),
				});

				return data;
			},

			async list() {
				const { data } = await request(endpoint("/keys"), {
					fetch,
					headers,
					responseType: "json",
					schema: v.object({ keys: v.array(apiKeyInfoSchema) }),
				});

				return data.keys;
			},

			async delete(id) {
				await request(endpoint(`/keys/${segment(id)}`), {
					method: "delete",
					fetch,
					headers,
					responseType: "void",
				});
			},
		},

		synonymSets: {
			async retrieve(name) {
				try {
					const { data } = await request(endpoint(`/synonym_sets/${segment(name)}`), {
						fetch,
						headers,
						responseType: "json",
						schema: synonymSetSchema,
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
				const { data } = await request(endpoint("/synonym_sets"), {
					fetch,
					headers,
					responseType: "json",
					schema: v.array(synonymSetSchema),
				});

				return data;
			},

			async upsert(name, items) {
				await request(endpoint(`/synonym_sets/${segment(name)}`), {
					method: "put",
					fetch,
					headers,
					json: { items },
					responseType: "void",
				});
			},

			async delete(name) {
				await request(endpoint(`/synonym_sets/${segment(name)}`), {
					method: "delete",
					fetch,
					headers,
					responseType: "void",
				});
			},
		},
	};
}

/** Needs no api key, like for a readiness check before indexing. */
export async function isTypesenseHealthy(options: Pick<ClientOptions, "url" | "fetch">): Promise<boolean> {
	try {
		const { data } = await request(createEndpoint(options.url)("/health"), {
			fetch: options.fetch,
			responseType: "json",
			schema: v.object({ ok: v.boolean() }),
			timeout: 5000,
		});

		return data.ok;
	} catch (error) {
		/** Unreachable, or not ready, which responds with 503. */
		if (error instanceof RequestError) {
			return false;
		}

		throw error;
	}
}
