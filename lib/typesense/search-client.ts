import * as v from "valibot";

import { request } from "#/lib/request/request.ts";
import {
	type Collection,
	type DocumentInputOf,
	type DocumentOf,
	type FacetField,
	type Field,
	type Fields,
	type FieldSelection,
	type GeopointField,
	type HitDocument,
	type IncludeField,
	type InfixField,
	type NumberField,
	type QueryField,
	selectDocumentSchema,
	type SortField,
	type StringField,
	type TopLevelField,
} from "#/lib/typesense/collection.ts";
import { CollectionNotFoundError, isCollectionNotFound, mapErrors } from "#/lib/typesense/errors.ts";
import {
	type AnyFacet,
	type AnyFacetBy,
	type AnyFields,
	type CheckedFacets,
	type FacetBy,
	type FacetByOf,
	type FacetCount,
	type FacetKey,
	type FacetQuery,
	type FacetRanges,
	type Facets,
	type FacetsOf,
	type FacetStats,
	formatFacetBy,
	getFacetBy,
	getFacetCondition,
	isDisjunctive,
} from "#/lib/typesense/facets.ts";
import {
	buildFilter,
	type Condition,
	type Filter,
	type FilterBuilder,
	getFilterBuilder,
} from "#/lib/typesense/filter.ts";
import {
	highlightEndTag,
	type HighlightSegment,
	highlightStartTag,
	parseHighlight,
} from "#/lib/typesense/highlight.ts";
import { type ClientOptions, createEndpoint, createHeaders, segment } from "#/lib/typesense/http.ts";

type FieldsOf<TCollection extends Collection> = TCollection["fields"];

export type SortBy<TFields extends Fields> =
	| { field: SortField<TFields> | "_text_match"; order: "asc" | "desc" }
	/** By the distance from a point of latitude and longitude. */
	| { field: GeopointField<TFields>; from: readonly [number, number]; order: "asc" | "desc" };

export type InfixMode = "off" | "always" | "fallback";

interface QueryOptions<TInfix> {
	/**
	 * A non-negative integer, on all fields or none. Without weights, Typesense weighs fields by their order in
	 * `queryBy`.
	 */
	weight?: number;
	/** `false` only matches whole words, so "vien" no longer finds "Vienna". The default is `true`. */
	prefix?: boolean;
	/** The default is 2. */
	typos?: 0 | 1 | 2;
	/** `fallback` matches the middle of words when nothing else matches. Only for fields with `infix: true`. */
	infix?: TInfix;
}

/** A field, or a field with options, which the client sends as lists in the order of `queryBy`. */
export type QueryBy<TFields extends Fields> =
	| QueryField<TFields>
	| {
			[K in QueryField<TFields>]: { field: K } & QueryOptions<K extends InfixField<TFields> ? InfixMode : never>;
	  }[QueryField<TFields>];

export type QueryKey<TQuery> = TQuery extends string ? TQuery : TQuery extends { field: infer TKey } ? TKey : never;

export interface SearchParams<
	TCollection extends Collection,
	TFacet extends FacetBy<FieldsOf<TCollection>> = never,
	THighlight extends QueryField<FieldsOf<TCollection>> = never,
	TQuery extends QueryBy<FieldsOf<TCollection>> = QueryBy<FieldsOf<TCollection>>,
	TSort extends SortBy<FieldsOf<TCollection>> = SortBy<FieldsOf<TCollection>>,
	TExclude extends TopLevelField<TCollection> = never,
	TInclude extends IncludeField<TCollection> = never,
> {
	/** `*` matches all documents, like to list them by a filter. */
	q: string;
	queryBy: ReadonlyArray<TQuery>;
	filterBy?: (f: FilterBuilder<FieldsOf<TCollection>>) => Condition;
	/** Fields, or objects with options, like ranges to count. */
	facetBy?: ReadonlyArray<TFacet>;
	/** Of a string facet in `facetBy`, at most one for each search. */
	facetQuery?: FacetQuery<NoInfer<FacetKey<TFacet>> & StringField<FieldsOf<TCollection>>>;
	/** Values of each facet, except ranges, which are all counted. The default is 10. */
	maxFacetValues?: number;
	/** At most three, after which Typesense sorts by relevance. */
	sortBy?: ReadonlyArray<TSort>;
	/**
	 * Results only contain highlights for these fields, which must be in `queryBy`, because Typesense ignores others.
	 * `full` highlights the whole value of a long text, rather than a snippet around the matches.
	 */
	highlightFields?: ReadonlyArray<THighlight | { field: THighlight; full?: boolean }>;
	/** Words before and after the matches in a snippet. The default is 4. */
	highlightAffixWords?: number;
	/** Ranks documents that match a whole field exactly first. The default is `true`. */
	prioritizeExactMatch?: boolean;
	/** Ranks documents whose matches are closer to the start of a field first. The default is `false`. */
	prioritizeTokenPosition?: boolean;
	/** Ranks documents that match in more fields first. The default is `true`. */
	prioritizeNumMatchingFields?: boolean;
	/**
	 * How the scores of the queried fields combine: the best field, also by its weight, or the sum of all fields. The
	 * default is `max_score`.
	 */
	textMatchType?: "max_score" | "max_weight" | "sum_score";
	/**
	 * Drops words from the end of the query, one at a time, while fewer documents than this match, like 0 to only find
	 * documents with all words. The default is 1.
	 */
	dropTokensThreshold?: number;
	/** Searches for words with typos while fewer documents than this match. The default is 1. */
	typoTokensThreshold?: number;
	/** Documents at fixed positions, starting at 1, also those that don't match, like a featured document. */
	pinnedHits?: ReadonlyArray<{ id: string; position: number }>;
	/** Documents to leave out, also when they are pinned. */
	hiddenHits?: ReadonlyArray<string>;
	/** Top-level fields that hits leave out, like a long text, which the type of their documents omits. */
	excludeFields?: ReadonlyArray<TExclude>;
	/**
	 * Top-level fields that hits only contain, and `id`, which the type of their documents picks. Not with
	 * `excludeFields`.
	 */
	includeFields?: ReadonlyArray<TInclude>;
	/** Starts at 1. */
	page?: number;
	/** The default is 10, and the maximum 250. */
	perPage?: number;
	/**
	 * Parameters that the client does not support yet, which must not change the shape of the response.
	 *
	 * @see {@link https://typesense.org/docs/latest/api/search.html#search-parameters}
	 */
	additionalParams?: Record<string, string | number | boolean>;
}

type FirstKey<TPath extends string> = TPath extends `${infer TKey}.${string}` ? TKey : TPath;

type RestPaths<TPath extends string, TKey extends string> = TPath extends TKey
	? ""
	: TPath extends `${TKey}.${infer TRest}`
		? TRest
		: never;

/**
 * The highlights of the fields at the paths, in the shape of the document, with an entry for each item of an array,
 * also for those that don't match, so that the highlight of a person's name stays with their hobbies.
 */
export type Highlights<T, TPath extends string> =
	T extends ReadonlyArray<infer TItem>
		? Array<Highlights<NonNullable<TItem>, TPath>>
		: "" extends TPath
			? Array<HighlightSegment>
			: {
					[K in keyof T & string as K extends FirstKey<TPath> ? K : never]?: Highlights<
						NonNullable<T[K]>,
						RestPaths<TPath, K>
					>;
				};

/** The geopoint fields that results are sorted by the distance of. */
export type DistanceField<TSort> = TSort extends { field: infer TField extends string; from: unknown } ? TField : never;

export interface SearchHit<
	TCollection extends Collection,
	THighlight extends string,
	TDistance extends string = never,
	TSelect = never,
> {
	document: HitDocument<TCollection, TSelect>;
	/** Typesense highlights the values that it stores, which are those of the input of the document schema. */
	highlights: Highlights<DocumentInputOf<TCollection>, THighlight>;
	/** In metres, for the fields that results are sorted by the distance of. */
	distances: Record<TDistance, number>;
	/** Pinned, rather than ranked, like for a "featured" label. */
	isCurated: boolean;
}

export interface SearchResult<
	TCollection extends Collection,
	TFacet,
	THighlight extends string,
	TDistance extends string = never,
	TSelect = never,
> {
	found: number;
	/** Number of documents in the collection. */
	outOf: number;
	page: number;
	hits: Array<SearchHit<TCollection, THighlight, TDistance, TSelect>>;
	/** A facet without values is an empty list, not missing. */
	facets: Facets<TFacet>;
	/** Of the number facets, when documents have values. */
	facetStats: Partial<Record<FacetKey<TFacet> & NumberField<FieldsOf<TCollection>>, FacetStats>>;
	/** Whether a facet has more values than `maxFacetValues`, like for a "show more" link. */
	facetHasMore: Record<FacetKey<TFacet> & string, boolean>;
}

/** A search of a collection, created with `defineSearch()`, which keeps the types of each search in `multiSearch()`. */
export interface SearchRequest<
	TCollection extends Collection,
	TFacet extends FacetBy<FieldsOf<TCollection>>,
	THighlight extends QueryField<FieldsOf<TCollection>>,
	TQuery extends QueryBy<FieldsOf<TCollection>>,
	TSort extends SortBy<FieldsOf<TCollection>>,
	TExclude extends TopLevelField<TCollection>,
	TInclude extends IncludeField<TCollection>,
> {
	collection: TCollection;
	/** Name or alias of the collection. */
	name: string;
	params: SearchParams<TCollection, TFacet, THighlight, TQuery, TSort, TExclude, TInclude>;
}

/** The params of any collection, which the implementation handles without the types of its fields. */
interface AnySearchParams extends Omit<
	SearchParams<Collection>,
	"excludeFields" | "facetBy" | "facetQuery" | "filterBy" | "highlightFields" | "includeFields" | "queryBy" | "sortBy"
> {
	excludeFields?: ReadonlyArray<string>;
	includeFields?: ReadonlyArray<string>;
	queryBy: ReadonlyArray<string | ({ field: string } & QueryOptions<InfixMode>)>;
	/** `never`, so that the function of any collection is assignable, which receives the builder for its fields. */
	filterBy?: (f: never) => Condition;
	facetBy?: ReadonlyArray<AnyFacetBy>;
	facetQuery?: FacetQuery<string>;
	sortBy?: ReadonlyArray<{ field: string; from?: readonly [number, number]; order: "asc" | "desc" }>;
	highlightFields?: ReadonlyArray<string | { field: string; full?: boolean }>;
}

interface AnySearchRequest {
	collection: Collection;
	name: string;
	params: AnySearchParams;
}

interface AnySearchResult extends Omit<SearchResult<Collection, string, string>, "facetStats"> {
	facetStats: Record<string, FacetStats>;
}

interface AnyGroupedSearchResult extends Omit<AnySearchResult, "hits"> {
	foundDocuments: number;
	groups: Array<{ key: Array<unknown>; found: number; hits: AnySearchResult["hits"] }>;
}

export function defineSearch<
	TCollection extends Collection,
	const TQuery extends QueryBy<FieldsOf<TCollection>>,
	const TFacet extends FacetBy<FieldsOf<TCollection>> = never,
	const THighlight extends NoInfer<QueryKey<TQuery>> & QueryField<FieldsOf<TCollection>> = never,
	const TSort extends SortBy<FieldsOf<TCollection>> = never,
	const TExclude extends TopLevelField<TCollection> = never,
	const TInclude extends IncludeField<TCollection> = never,
>(
	collection: TCollection,
	name: string,
	params: SearchParams<TCollection, TFacet, THighlight, TQuery, TSort, TExclude, TInclude>,
	/** Inferred from the params only, not from the array of `multiSearch()`, which would widen them to all fields. */
): SearchRequest<
	TCollection,
	NoInfer<TFacet>,
	NoInfer<THighlight>,
	NoInfer<TQuery>,
	NoInfer<TSort>,
	NoInfer<TExclude>,
	NoInfer<TInclude>
> {
	return { collection, name, params };
}

type ResultOf<TRequest> =
	TRequest extends SearchRequest<
		infer TCollection,
		infer TFacet,
		infer THighlight,
		infer _TQuery,
		infer TSort,
		infer TExclude,
		infer TInclude
	>
		? SearchResult<TCollection, TFacet, THighlight, DistanceField<TSort>, FieldSelection<TExclude, TInclude>>
		: never;

/** A hit of a union search, with the index of the search that found it, which narrows its document and highlights. */
type UnionHitOf<TRequests extends ReadonlyArray<unknown>> = {
	[K in keyof TRequests]: K extends `${infer TIndex extends number}`
		? ResultOf<TRequests[K]> extends { hits: Array<infer THit> }
			? THit & { searchIndex: TIndex }
			: never
		: never;
}[number];

export interface UnionSearchResult<THit> {
	/** Of all searches. */
	found: number;
	/** Number of documents in the collections. */
	outOf: number;
	page: number;
	/** Ranked together, like the hits of one search. */
	hits: Array<THit>;
}

/** Typesense ignores facets in a union search, so a search of a union has none. */
type UnionSearchRequest = AnySearchRequest & { params: { facetBy?: ReadonlyArray<never> } };

/** A search with facets, by their field, and the values that are selected in each. */
export interface FacetedSearchParams<
	TCollection extends Collection,
	TFacets,
	THighlight extends QueryField<FieldsOf<TCollection>>,
	TQuery extends QueryBy<FieldsOf<TCollection>>,
	TSort extends SortBy<FieldsOf<TCollection>>,
	TExclude extends TopLevelField<TCollection>,
	TInclude extends IncludeField<TCollection>,
> extends Omit<
	SearchParams<TCollection, never, THighlight, TQuery, TSort, TExclude, TInclude>,
	"facetBy" | "facetQuery"
> {
	/** Filters the documents by the selected values, in addition to `filterBy`, and counts the values of each facet. */
	facets: TFacets;
	/** Of a string facet, counted like the facet, so without its own selection in `or` mode. */
	facetQuery?: FacetQuery<NoInfer<keyof TFacets & string> & StringField<FieldsOf<TCollection>>>;
}

type FieldValue<TField> =
	TField extends Field<"string">
		? string
		: TField extends Field<"string[]">
			? Array<string>
			: TField extends Field<"float" | "int32" | "int64">
				? number
				: TField extends Field<"float[]" | "int32[]" | "int64[]">
					? Array<number>
					: TField extends Field<"bool">
						? boolean
						: TField extends Field<"bool[]">
							? Array<boolean>
							: never;

/** The values of the fields of `groupBy`, in their order, with a list for an array field. */
export type GroupKey<TFields extends Fields, TGroup extends ReadonlyArray<string>> = {
	-readonly [I in keyof TGroup]: FieldValue<TFields[TGroup[I]]>;
};

export interface GroupedSearchParams<
	TCollection extends Collection,
	TFacet extends FacetBy<FieldsOf<TCollection>>,
	THighlight extends QueryField<FieldsOf<TCollection>>,
	TQuery extends QueryBy<FieldsOf<TCollection>>,
	TSort extends SortBy<FieldsOf<TCollection>>,
	TExclude extends TopLevelField<TCollection>,
	TInclude extends IncludeField<TCollection>,
	TGroup extends ReadonlyArray<FacetField<FieldsOf<TCollection>>>,
> extends SearchParams<TCollection, TFacet, THighlight, TQuery, TSort, TExclude, TInclude> {
	/** Facet fields, whose values group the hits. Pages count groups, rather than hits. */
	groupBy: TGroup;
	/** Hits in each group, from 1 to 99. The default is 3. */
	groupLimit?: number;
}

export interface SearchGroup<
	TCollection extends Collection,
	THighlight extends string,
	TDistance extends string,
	TSelect,
	TKey,
> {
	/** Empty for documents without values for the fields. */
	key: TKey | [];
	/** Number of documents in the group. */
	found: number;
	hits: Array<SearchHit<TCollection, THighlight, TDistance, TSelect>>;
}

export interface GroupedSearchResult<
	TCollection extends Collection,
	TFacet,
	THighlight extends string,
	TDistance extends string,
	TSelect,
	TKey,
> extends Omit<SearchResult<TCollection, TFacet, THighlight, TDistance, TSelect>, "hits"> {
	/** Number of groups. */
	found: number;
	foundDocuments: number;
	groups: Array<SearchGroup<TCollection, THighlight, TDistance, TSelect, TKey>>;
}

/**
 * Needs an api key with the `documents:search` action. Services depend on this interface, so that tests can pass a
 * fake.
 */
/** Options of the request, rather than of the search. */
export interface SearchOptions {
	/** Aborts the request, like a search that a newer one replaces, which throws an `AbortError`. */
	signal?: AbortSignal;
}

export interface TypesenseSearchClient {
	/** Throws a `CollectionNotFoundError` when neither an alias nor a collection with the name exists. */
	search: <
		TCollection extends Collection,
		const TQuery extends QueryBy<FieldsOf<TCollection>>,
		const TFacet extends FacetBy<FieldsOf<TCollection>> = never,
		const THighlight extends NoInfer<QueryKey<TQuery>> & QueryField<FieldsOf<TCollection>> = never,
		const TSort extends SortBy<FieldsOf<TCollection>> = never,
		const TExclude extends TopLevelField<TCollection> = never,
		const TInclude extends IncludeField<TCollection> = never,
	>(
		collection: TCollection,
		name: string,
		params: SearchParams<TCollection, TFacet, THighlight, TQuery, TSort, TExclude, TInclude>,
		options?: SearchOptions,
	) => Promise<SearchResult<TCollection, TFacet, THighlight, DistanceField<TSort>, FieldSelection<TExclude, TInclude>>>;
	/** Groups the hits by the values of facet fields, like letters by their sender. */
	groupedSearch: <
		TCollection extends Collection,
		const TQuery extends QueryBy<FieldsOf<TCollection>>,
		const TGroup extends ReadonlyArray<FacetField<FieldsOf<TCollection>>>,
		const TFacet extends FacetBy<FieldsOf<TCollection>> = never,
		const THighlight extends NoInfer<QueryKey<TQuery>> & QueryField<FieldsOf<TCollection>> = never,
		const TSort extends SortBy<FieldsOf<TCollection>> = never,
		const TExclude extends TopLevelField<TCollection> = never,
		const TInclude extends IncludeField<TCollection> = never,
	>(
		collection: TCollection,
		name: string,
		params: GroupedSearchParams<TCollection, TFacet, THighlight, TQuery, TSort, TExclude, TInclude, TGroup>,
		options?: SearchOptions,
	) => Promise<
		GroupedSearchResult<
			TCollection,
			TFacet,
			THighlight,
			DistanceField<TSort>,
			FieldSelection<TExclude, TInclude>,
			GroupKey<FieldsOf<TCollection>, TGroup>
		>
	>;
	/**
	 * Filters by the selected values of each facet, and counts the values of each facet as its mode needs, in one
	 * request: facets in `or` mode with a selection are counted by their own search, without their own selection.
	 */
	facetedSearch: <
		TCollection extends Collection,
		const TQuery extends QueryBy<FieldsOf<TCollection>>,
		const TFacets extends FacetsOf<FieldsOf<TCollection>>,
		const THighlight extends NoInfer<QueryKey<TQuery>> & QueryField<FieldsOf<TCollection>> = never,
		const TSort extends SortBy<FieldsOf<TCollection>> = never,
		const TExclude extends TopLevelField<TCollection> = never,
		const TInclude extends IncludeField<TCollection> = never,
	>(
		collection: TCollection,
		name: string,
		params: FacetedSearchParams<
			TCollection,
			TFacets & CheckedFacets<TFacets>,
			THighlight,
			TQuery,
			TSort,
			TExclude,
			TInclude
		>,
		options?: SearchOptions,
	) => Promise<
		SearchResult<TCollection, FacetByOf<TFacets>, THighlight, DistanceField<TSort>, FieldSelection<TExclude, TInclude>>
	>;
	/**
	 * The document with the id, or `null`. A search, rather than a retrieval, so that the search api key is enough, and
	 * the filters that a scoped key embeds apply.
	 */
	getDocument: <TCollection extends Collection>(
		collection: TCollection,
		name: string,
		id: string,
		options?: SearchOptions,
	) => Promise<DocumentOf<TCollection> | null>;
	/** Several searches in one request, like the results and the facet counts without a filter. */
	multiSearch: <const TRequests extends ReadonlyArray<AnySearchRequest>>(
		requests: TRequests,
		options?: SearchOptions,
	) => Promise<{ -readonly [K in keyof TRequests]: ResultOf<TRequests[K]> }>;
	/**
	 * Several searches, whose hits are ranked together in one list, with one page, like a search of all kinds of records.
	 * Each search must sort by fields of the same types, and all queries must be `*`, or none. The searches have no
	 * facets, page and number of hits per page, which Typesense ignores.
	 */
	unionSearch: <const TRequests extends ReadonlyArray<UnionSearchRequest>>(
		requests: TRequests,
		params?: { page?: number; perPage?: number },
		options?: SearchOptions,
	) => Promise<UnionSearchResult<UnionHitOf<TRequests>>>;
}

function formatSortBy(sortBy: NonNullable<AnySearchParams["sortBy"]>[number]): string {
	if (sortBy.from != null) {
		return `${sortBy.field}(${String(sortBy.from[0])}, ${String(sortBy.from[1])}):${sortBy.order}`;
	}

	return `${sortBy.field}:${sortBy.order}`;
}

/** The options of the fields as lists in the order of `queryBy`, only for options that a field sets. */
function getQueryParameters(queryBy: AnySearchParams["queryBy"]): Record<string, string> {
	const fields = queryBy.map((entry) => (typeof entry === "string" ? { field: entry } : entry));
	const weights = fields.map(({ weight }) => weight);
	const parameters: Record<string, string> = { query_by: fields.map(({ field }) => field).join(",") };

	if (weights.some((weight) => weight != null)) {
		/** Typesense ignores weights that are not integers, without an error. */
		if (!weights.every((weight) => weight != null && Number.isInteger(weight) && weight >= 0)) {
			throw new TypeError("Query weights must be non-negative integers, on all fields or none.");
		}

		parameters.query_by_weights = weights.join(",");
	}

	if (fields.some(({ prefix }) => prefix != null)) {
		parameters.prefix = fields.map(({ prefix }) => String(prefix ?? true)).join(",");
	}

	if (fields.some(({ typos }) => typos != null)) {
		parameters.num_typos = fields.map(({ typos }) => String(typos ?? 2)).join(",");
	}

	if (fields.some(({ infix }) => infix != null)) {
		parameters.infix = fields.map(({ infix }) => infix ?? "off").join(",");
	}

	return parameters;
}

/** Typesense reads the ids of pinned and hidden hits without escaping, separated by `,` and `:`. */
function formatHitId(id: string): string {
	if (id.includes(",") || id.includes(":")) {
		throw new TypeError(`Cannot pin or hide the document "${id}", whose id contains "," or ":".`);
	}

	return id;
}

function formatPinnedHit({ id, position }: { id: string; position: number }): string {
	if (!Number.isInteger(position) || position < 1) {
		throw new TypeError(`Cannot pin the document "${id}" at position ${String(position)}.`);
	}

	return `${formatHitId(id)}:${String(position)}`;
}

const defaultMaxFacetValues = 10;

/**
 * One value more than `maxFacetValues`, to know whether a facet has more, and at least the number of ranges of each
 * facet, which Typesense would leave out otherwise. The limit applies to all facets of a search.
 */
function getFacetLimit(facetBy: ReadonlyArray<AnyFacetBy>, maxFacetValues = defaultMaxFacetValues): number {
	const rangeCounts = facetBy.map((entry) =>
		typeof entry === "string" || entry.ranges == null ? 0 : Object.keys(entry.ranges).length,
	);

	return Math.max(maxFacetValues + 1, ...rangeCounts);
}

export function getSearchParameters(params: AnySearchParams): Record<string, string | number | boolean> {
	/** Typesense would exclude the fields from those it includes. */
	if ((params.excludeFields?.length ?? 0) > 0 && (params.includeFields?.length ?? 0) > 0) {
		throw new TypeError("Cannot both include and exclude fields.");
	}

	const filter = buildFilter(params.filterBy as ((f: FilterBuilder<Fields>) => Condition) | undefined);
	const highlightFields = (params.highlightFields ?? []).map((entry) =>
		typeof entry === "string" ? { field: entry, full: false } : { field: entry.field, full: entry.full === true },
	);
	const fullHighlightFields = highlightFields.filter(({ full }) => full).map(({ field }) => field);

	return {
		...params.additionalParams,
		q: params.q,
		...getQueryParameters(params.queryBy),
		...(filter != null ? { filter_by: filter } : undefined),
		...(params.facetBy != null && params.facetBy.length > 0
			? { facet_by: params.facetBy.map(formatFacetBy).join(",") }
			: undefined),
		/** Typesense reads the rest after the field as text, so it needs no escaping, and matches all values when empty. */
		...(params.facetQuery != null && params.facetQuery.prefix.trim() !== ""
			? { facet_query: `${params.facetQuery.field}:${params.facetQuery.prefix}` }
			: undefined),
		...(params.facetBy != null && params.facetBy.length > 0
			? { max_facet_values: getFacetLimit(params.facetBy, params.maxFacetValues) }
			: undefined),
		...(params.sortBy != null && params.sortBy.length > 0
			? { sort_by: params.sortBy.map(formatSortBy).join(",") }
			: undefined),
		/** Highlights all queried fields by default. */
		highlight_fields: highlightFields.length > 0 ? highlightFields.map(({ field }) => field).join(",") : "none",
		...(fullHighlightFields.length > 0 ? { highlight_full_fields: fullHighlightFields.join(",") } : undefined),
		...(params.highlightAffixWords != null ? { highlight_affix_num_tokens: params.highlightAffixWords } : undefined),
		highlight_start_tag: highlightStartTag,
		highlight_end_tag: highlightEndTag,
		/** Leaves out the deprecated `highlights`, which repeat `highlight`. */
		enable_highlight_v1: false,
		...(params.pinnedHits != null && params.pinnedHits.length > 0
			? { pinned_hits: params.pinnedHits.map(formatPinnedHit).join(",") }
			: undefined),
		...(params.hiddenHits != null && params.hiddenHits.length > 0
			? { hidden_hits: params.hiddenHits.map(formatHitId).join(",") }
			: undefined),
		...(params.excludeFields != null && params.excludeFields.length > 0
			? { exclude_fields: params.excludeFields.join(",") }
			: undefined),
		...(params.includeFields != null && params.includeFields.length > 0
			? { include_fields: [...new Set(["id", ...params.includeFields])].join(",") }
			: undefined),
		...(params.prioritizeExactMatch != null ? { prioritize_exact_match: params.prioritizeExactMatch } : undefined),
		...(params.prioritizeTokenPosition != null
			? { prioritize_token_position: params.prioritizeTokenPosition }
			: undefined),
		...(params.prioritizeNumMatchingFields != null
			? { prioritize_num_matching_fields: params.prioritizeNumMatchingFields }
			: undefined),
		...(params.textMatchType != null ? { text_match_type: params.textMatchType } : undefined),
		...(params.dropTokensThreshold != null ? { drop_tokens_threshold: params.dropTokensThreshold } : undefined),
		...(params.typoTokensThreshold != null ? { typo_tokens_threshold: params.typoTokensThreshold } : undefined),
		...(params.page != null ? { page: params.page } : undefined),
		...(params.perPage != null ? { per_page: params.perPage } : undefined),
	};
}

/** The params that decide which documents match, which searches that count them need too. */
function getMatchingParams(
	params: AnySearchParams,
): Pick<AnySearchParams, "q" | "queryBy" | "dropTokensThreshold" | "typoTokensThreshold" | "additionalParams"> {
	return {
		q: params.q,
		queryBy: params.queryBy,
		dropTokensThreshold: params.dropTokensThreshold,
		typoTokensThreshold: params.typoTokensThreshold,
		additionalParams: params.additionalParams,
	};
}

const snippetSchema = v.object({ snippet: v.string(), value: v.optional(v.string()) });

const hitSchema = v.object({
	document: v.unknown(),
	highlight: v.optional(v.record(v.string(), v.unknown()), {}),
	/** Only when sorting by distance. */
	geo_distance_meters: v.optional(v.record(v.string(), v.number()), {}),
	curated: v.optional(v.boolean(), false),
});

const responseSchema = v.object({
	found: v.number(),
	out_of: v.number(),
	page: v.number(),
	/** Grouped searches respond with `grouped_hits` instead. */
	hits: v.optional(v.array(hitSchema), []),
	found_docs: v.optional(v.number()),
	grouped_hits: v.optional(
		v.array(v.object({ group_key: v.array(v.unknown()), found: v.number(), hits: v.array(hitSchema) })),
		[],
	),
	facet_counts: v.optional(
		v.array(
			v.object({
				field_name: v.string(),
				counts: v.array(v.object({ value: v.string(), count: v.number(), highlighted: v.optional(v.string()) })),
				stats: v.optional(
					v.object({
						min: v.optional(v.number()),
						max: v.optional(v.number()),
						avg: v.optional(v.number()),
						sum: v.optional(v.number()),
					}),
				),
			}),
		),
		[],
	),
});

/**
 * The paths of the highlighted fields as a tree, like `persons` with `name` and `hobbies`. For a field, whether it is
 * highlighted in full.
 */
type PathTree = Map<string, PathTree | HighlightKind>;

type HighlightKind = "snippet" | "full";

function getPathTree(highlightFields: AnySearchParams["highlightFields"] = []): PathTree {
	const root: PathTree = new Map();

	for (const entry of highlightFields) {
		const path = typeof entry === "string" ? entry : entry.field;
		const kind: HighlightKind = typeof entry !== "string" && entry.full === true ? "full" : "snippet";
		const keys = path.split(".");
		const last = keys.pop()!;
		let tree = root;

		for (const key of keys) {
			const node = tree.get(key);
			const child = typeof node === "object" ? node : new Map<string, PathTree | HighlightKind>();
			tree.set(key, child);
			tree = child;
		}

		tree.set(last, kind);
	}

	return root;
}

/** Follows the paths, rather than looking for snippets, which a document may also have as a field. */
function parseHighlights(value: unknown, tree: PathTree | HighlightKind): unknown {
	if (Array.isArray(value)) {
		return value.map((item: unknown) => parseHighlights(item, tree));
	}

	if (typeof tree === "string") {
		const { snippet, value: fullValue } = v.parse(snippetSchema, value);

		/** Typesense highlights short values in full in the snippet too. */
		return parseHighlight(tree === "full" ? (fullValue ?? snippet) : snippet);
	}

	const highlights: Record<string, unknown> = {};

	if (typeof value === "object" && value != null) {
		for (const [key, child] of tree) {
			const fieldValue = (value as Record<string, unknown>)[key];

			if (fieldValue != null) {
				highlights[key] = parseHighlights(fieldValue, child);
			}
		}
	}

	return highlights;
}

function createHitParser(
	collection: Collection,
	params: AnySearchParams,
): (hit: v.InferOutput<typeof hitSchema>) => AnySearchResult["hits"][number] {
	const highlightTree = getPathTree(params.highlightFields);
	const documentSchema = selectDocumentSchema(collection, params);

	return (hit) => {
		return {
			document: v.parse(documentSchema, hit.document) as DocumentOf<Collection>,
			/** `Highlights` types them for callers, from the paths. */
			highlights: parseHighlights(hit.highlight, highlightTree) as AnySearchResult["hits"][number]["highlights"],
			distances: hit.geo_distance_meters,
			isCurated: hit.curated,
		};
	};
}

function parseResponse(
	collection: Collection,
	params: AnySearchParams,
	data: unknown,
): {
	response: v.InferOutput<typeof responseSchema>;
	parseHit: (hit: v.InferOutput<typeof hitSchema>) => AnySearchResult["hits"][number];
	result: AnySearchResult;
} {
	const response = v.parse(responseSchema, data);
	const parseHit = createHitParser(collection, params);

	const maxFacetValues = params.maxFacetValues ?? defaultMaxFacetValues;
	const ranges = new Map<string, FacetRanges>();
	const facets: Record<string, Array<FacetCount>> = {};
	const facetStats: Record<string, FacetStats> = {};
	const facetHasMore: Record<string, boolean> = {};
	for (const facetBy of params.facetBy ?? []) {
		const field = typeof facetBy === "string" ? facetBy : facetBy.field;
		facets[field] = [];
		facetHasMore[field] = false;

		if (typeof facetBy !== "string" && facetBy.ranges != null) {
			ranges.set(field, facetBy.ranges);
			/** Also when Typesense leaves out the facet, like without documents. */
			facets[field] = Object.keys(facetBy.ranges).map((label) => {
				return { value: label, count: 0 };
			});
		}
	}
	for (const facet of response.facet_counts) {
		const isQueried = params.facetQuery?.field === facet.field_name;
		const counts = facet.counts.map(({ value, count, highlighted }): FacetCount =>
			isQueried ? { value, count, highlight: parseHighlight(highlighted ?? value) } : { value, count },
		);
		const facetRanges = ranges.get(facet.field_name);

		if (facetRanges == null) {
			facets[facet.field_name] = counts.slice(0, maxFacetValues);
			facetHasMore[facet.field_name] = counts.length > maxFacetValues;
		} else {
			/** In the order of their definition, also ranges without documents, which Typesense leaves out. */
			facets[facet.field_name] = Object.keys(facetRanges).map((label) => {
				return { value: label, count: counts.find(({ value }) => value === label)?.count ?? 0 };
			});
		}

		const { min, max, avg, sum } = facet.stats ?? {};
		if (min != null && max != null && avg != null && sum != null) {
			facetStats[facet.field_name] = { min, max, avg, sum };
		}
	}

	const result = {
		found: response.found,
		outOf: response.out_of,
		page: response.page,
		hits: response.hits.map(parseHit),
		facets,
		facetStats,
		facetHasMore,
	};

	return { response, parseHit, result };
}

export function parseSearchResponse(collection: Collection, params: AnySearchParams, data: unknown): AnySearchResult {
	return parseResponse(collection, params, data).result;
}

export function parseGroupedSearchResponse(
	collection: Collection,
	params: AnySearchParams,
	data: unknown,
): AnyGroupedSearchResult {
	const { response, parseHit, result } = parseResponse(collection, params, data);
	const { hits: _hits, ...rest } = result;

	return {
		...rest,
		foundDocuments: response.found_docs ?? 0,
		groups: response.grouped_hits.map((group) => {
			return { key: group.group_key, found: group.found, hits: group.hits.map(parseHit) };
		}),
	};
}

const multiSearchErrorSchema = v.object({ code: v.number(), error: v.string() });

const multiSearchResponseSchema = v.object({ results: v.array(v.unknown()) });

const unionSearchResponseSchema = v.union([
	multiSearchErrorSchema,
	v.object({
		found: v.number(),
		out_of: v.number(),
		page: v.number(),
		hits: v.array(v.object({ ...hitSchema.entries, search_index: v.number() })),
	}),
]);

/** What Typesense compares the sorting of union searches by. */
function getSortTypes(request: AnySearchRequest): Array<string> {
	return (request.params.sortBy ?? []).map((sortBy) => {
		if (sortBy.field === "_text_match") {
			return "_text_match";
		}

		return sortBy.from != null ? "geopoint distance" : (request.collection.fields[sortBy.field]?.type ?? "unknown");
	});
}

/** Rejects what Typesense would reject or ignore, with the fields in the message. */
function assertUnionSearches(requests: ReadonlyArray<AnySearchRequest>): void {
	const [first, ...rest] = requests;

	if (first == null) {
		throw new TypeError("A union search needs at least one search.");
	}

	for (const [index, { params }] of requests.entries()) {
		if (
			(params.facetBy?.length ?? 0) > 0 ||
			params.facetQuery != null ||
			params.page != null ||
			params.perPage != null
		) {
			throw new TypeError(
				`Search ${String(index)} of the union has facets or a page, which Typesense ignores in a union search.`,
			);
		}
	}

	/** Only queries other than `*` sort by relevance. */
	if (rest.some(({ params }) => (params.q === "*") !== (first.params.q === "*"))) {
		throw new TypeError("The searches of a union must all have the query `*`, or none.");
	}

	const describe = (request: AnySearchRequest) => {
		const types = getSortTypes(request);

		return (request.params.sortBy ?? []).map(({ field }, index) => `${field} (${types[index]!})`).join(", ") || "none";
	};
	const firstTypes = getSortTypes(first).join();

	for (const [index, request] of rest.entries()) {
		if (getSortTypes(request).join() !== firstTypes) {
			throw new TypeError(
				`The searches of a union must sort by fields of the same types, but search 0 sorts by ${describe(first)}, and search ${String(index + 1)} by ${describe(request)}.`,
			);
		}
	}
}

/** @see {@link https://typesense.org/docs/latest/api/search.html} */
export function createTypesenseSearchClient(options: ClientOptions): TypesenseSearchClient {
	const { apiKey, fetch } = options;

	const endpoint = createEndpoint(options.url);
	const headers = createHeaders(apiKey);

	async function search(
		collection: Collection,
		name: string,
		params: AnySearchParams,
		searchOptions: SearchOptions = {},
	): Promise<AnySearchResult> {
		const { data } = await mapErrors(
			request(endpoint(`/collections/${segment(name)}/documents/search`, getSearchParameters(params)), {
				fetch,
				headers,
				responseType: "json",
				retries: 2,
				signal: searchOptions.signal,
			}),
			name,
		);

		return parseSearchResponse(collection, params, data);
	}

	async function groupedSearch(
		collection: Collection,
		name: string,
		params: AnySearchParams & { groupBy: ReadonlyArray<string>; groupLimit?: number },
		searchOptions: SearchOptions = {},
	): Promise<AnyGroupedSearchResult> {
		const { groupBy, groupLimit, ...searchParams } = params;

		/** Typesense rejects other values. */
		if (groupLimit != null && !(Number.isInteger(groupLimit) && groupLimit >= 1 && groupLimit <= 99)) {
			throw new TypeError("The group limit must be an integer from 1 to 99.");
		}

		const parameters = {
			...getSearchParameters(searchParams),
			group_by: groupBy.join(","),
			...(groupLimit != null ? { group_limit: groupLimit } : undefined),
		};

		const { data } = await mapErrors(
			request(endpoint(`/collections/${segment(name)}/documents/search`, parameters), {
				fetch,
				headers,
				responseType: "json",
				retries: 2,
				signal: searchOptions.signal,
			}),
			name,
		);

		return parseGroupedSearchResponse(collection, searchParams, data);
	}

	async function getDocument(
		collection: Collection,
		name: string,
		id: string,
		searchOptions?: SearchOptions,
	): Promise<DocumentOf<Collection> | null> {
		const result = await search(
			collection,
			name,
			{ q: "*", queryBy: [], filterBy: () => getFilterBuilder<AnyFields>().eq("id", id), perPage: 1 },
			searchOptions,
		);

		return result.hits[0]?.document ?? null;
	}

	async function multiSearch(
		requests: ReadonlyArray<AnySearchRequest>,
		searchOptions: SearchOptions = {},
	): Promise<Array<AnySearchResult>> {
		const { data } = await request(endpoint("/multi_search"), {
			method: "post",
			fetch,
			headers,
			json: {
				searches: requests.map(({ name, params }) => {
					return { collection: name, ...getSearchParameters(params) };
				}),
			},
			responseType: "json",
			schema: multiSearchResponseSchema,
			signal: searchOptions.signal,
		});

		/** Responds with 200, and an error for each search that failed. */
		return data.results.map((result, index) => {
			const { collection, name, params } = requests[index]!;

			if (v.is(multiSearchErrorSchema, result)) {
				if (isCollectionNotFound(result.code, result.error)) {
					throw new CollectionNotFoundError(name, { cause: result });
				}

				throw new Error(`Search ${String(index)} of "${name}" failed with ${String(result.code)}: ${result.error}`);
			}

			return parseSearchResponse(collection, params, result);
		});
	}

	async function unionSearch(
		requests: ReadonlyArray<AnySearchRequest>,
		params: { page?: number; perPage?: number } = {},
		searchOptions: SearchOptions = {},
	): Promise<UnionSearchResult<AnySearchResult["hits"][number] & { searchIndex: number }>> {
		assertUnionSearches(requests);

		const parameters = {
			/** Otherwise Typesense responds with page 0. */
			page: params.page ?? 1,
			...(params.perPage != null ? { per_page: params.perPage } : undefined),
		};

		const { data } = await request(endpoint("/multi_search", parameters), {
			method: "post",
			fetch,
			headers,
			json: {
				union: true,
				searches: requests.map(({ name, params: searchParams }) => {
					return { collection: name, ...getSearchParameters(searchParams) };
				}),
			},
			responseType: "json",
			schema: unionSearchResponseSchema,
			signal: searchOptions.signal,
		});

		/** Responds with 200, and an error for the union. */
		if ("error" in data) {
			if (isCollectionNotFound(data.code, data.error)) {
				const missing = requests.find(({ name }) => data.error.includes(`\`${name}\``));
				throw new CollectionNotFoundError(missing?.name ?? requests.map(({ name }) => name).join(", "), {
					cause: data,
				});
			}

			throw new Error(`The union search failed with ${String(data.code)}: ${data.error}`);
		}

		const parsers = requests.map(({ collection, params: searchParams }) => createHitParser(collection, searchParams));

		return {
			found: data.found,
			outOf: data.out_of,
			page: data.page,
			hits: data.hits.map((hit) => {
				const parseHit = parsers[hit.search_index];

				if (parseHit == null) {
					throw new Error(`The union search responded with a hit of the unknown search ${String(hit.search_index)}.`);
				}

				return Object.assign(parseHit(hit), { searchIndex: hit.search_index });
			}),
		};
	}

	async function facetedSearch(
		collection: Collection,
		name: string,
		params: Omit<AnySearchParams, "facetBy"> & { facets: Readonly<Record<string, AnyFacet>> },
		searchOptions?: SearchOptions,
	): Promise<AnySearchResult> {
		const { facets, filterBy, facetQuery, ...searchParams } = params;

		const f = getFilterBuilder<AnyFields>();
		const filter = buildFilter(filterBy as ((f: FilterBuilder<Fields>) => Condition) | undefined);
		const entries = Object.entries(facets);
		const conditions = new Map(entries.map(([field, facet]) => [field, getFacetCondition(f, field, facet)]));

		/** The filter without the selection of one facet, for its counts. */
		function getFilter(except?: string): Filter | null {
			return f.and(filter, ...entries.filter(([field]) => field !== except).map(([field]) => conditions.get(field)));
		}

		const disjunctive = entries.filter(([, facet]) => isDisjunctive(facet));
		/** The facet query goes to the search that counts its facet. */
		const isFacetQueryOwn = disjunctive.some(([field]) => field === facetQuery?.field);

		const [result, ...facetResults] = await multiSearch(
			[
				{
					collection,
					name,
					params: {
						...searchParams,
						filterBy: () => getFilter(),
						facetBy: entries.map(([field, facet]) => getFacetBy(field, facet)),
						facetQuery: isFacetQueryOwn ? undefined : facetQuery,
					},
				},
				...disjunctive.map(([field, facet]): AnySearchRequest => {
					return {
						collection,
						name,
						params: {
							...getMatchingParams(searchParams),
							filterBy: () => getFilter(field),
							facetBy: [getFacetBy(field, facet)],
							facetQuery: facetQuery?.field === field ? facetQuery : undefined,
							maxFacetValues: searchParams.maxFacetValues,
							perPage: 0,
						},
					};
				}),
			],
			searchOptions,
		);

		/** The counts and stats of each facet in `or` mode with a selection come from its own search. */
		const facetFields = new Set(disjunctive.map(([field]) => field));
		const merged = {
			...result!,
			facets: { ...result!.facets },
			facetStats: Object.fromEntries(Object.entries(result!.facetStats).filter(([field]) => !facetFields.has(field))),
			facetHasMore: { ...result!.facetHasMore },
		};
		for (const [index, [field]] of disjunctive.entries()) {
			const facetResult = facetResults[index]!;
			merged.facets[field] = facetResult.facets[field] ?? [];
			merged.facetHasMore[field] = facetResult.facetHasMore[field] ?? false;

			const stats = facetResult.facetStats[field];
			if (stats != null) {
				merged.facetStats[field] = stats;
			}
		}

		/**
		 * Selected values outside the most frequent values, which Typesense leaves out, are counted by their own searches,
		 * only when there are any. Not for the field of the facet query, which leaves out values that don't match.
		 */
		const missing = disjunctive.flatMap(([field, facet]) => {
			const values = new Set(merged.facets[field]?.map(({ value }) => value));

			return facet.ranges != null || field === facetQuery?.field
				? []
				: (facet.selected ?? []).filter((value) => !values.has(String(value))).map((value) => [field, value] as const);
		});

		if (missing.length > 0) {
			const counts = await multiSearch(
				missing.map(([field, value]): AnySearchRequest => {
					return {
						collection,
						name,
						params: {
							...getMatchingParams(searchParams),
							/** Typesense compares the value with those of the field, which the types of the facet check. */
							filterBy: () => f.and(getFilter(field), f.eq(field, value as string)),
							perPage: 0,
						},
					};
				}),
				searchOptions,
			);

			for (const [index, [field, value]] of missing.entries()) {
				merged.facets[field] = [...(merged.facets[field] ?? []), { value: String(value), count: counts[index]!.found }];
			}
		}

		return merged;
	}

	/** The results cannot be implemented without casts, because TypeScript cannot relate them to the params. */
	return {
		search: search as unknown as TypesenseSearchClient["search"],
		groupedSearch: groupedSearch as unknown as TypesenseSearchClient["groupedSearch"],
		getDocument,
		multiSearch: multiSearch as unknown as TypesenseSearchClient["multiSearch"],
		facetedSearch: facetedSearch as unknown as TypesenseSearchClient["facetedSearch"],
		unionSearch: unionSearch as unknown as TypesenseSearchClient["unionSearch"],
	};
}
