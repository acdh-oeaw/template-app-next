import * as v from "valibot";

/** Latitude and longitude, which a tuple of two numbers in the document schema is indexed as. */
export type Geopoint = readonly [number, number];

type NumberType = "float" | "int32" | "int64";

export type FieldType =
	| "string"
	| "string[]"
	| NumberType
	| `${NumberType}[]`
	| "bool"
	| "bool[]"
	| "geopoint"
	| "geopoint[]";

interface BaseFieldOptions {
	/** Counts the values of the field in search results. */
	facet?: boolean;
}

interface StringFieldOptions extends BaseFieldOptions {
	/** Matches a query anywhere in a word, not only at its start, which needs more memory. */
	infix?: boolean;
	/**
	 * Language of the values, for languages that need their own tokenizer, like Japanese.
	 *
	 * @see {@link https://typesense.org/docs/latest/api/collections.html#field-parameters}
	 */
	locale?: string;
	/** Matches other forms of the same word, like "cities" for "city". */
	stem?: boolean;
}

interface NumberFieldOptions extends BaseFieldOptions {
	/** The default is `int64` for a schema with `v.integer()`, and `float` otherwise. */
	type?: NumberType;
}

interface StringSortOptions {
	/** Allows sorting by the field, which is the default for numbers, but not for strings. */
	sort?: boolean;
}

interface NumberSortOptions {
	/** `false` saves memory for numbers that are never sorted by. */
	sort?: boolean;
}

/** Fields in arrays, also in arrays of objects, cannot be sorted by. */
type FieldOptionsOf<TType extends FieldType> = TType extends "string"
	? StringFieldOptions & StringSortOptions
	: TType extends "string[]"
		? StringFieldOptions
		: TType extends NumberType
			? NumberFieldOptions & NumberSortOptions
			: TType extends `${NumberType}[]`
				? NumberFieldOptions
				: TType extends "bool"
					? BaseFieldOptions & NumberSortOptions
					: BaseFieldOptions;

/** The options of all field types, which the options of each type are a subset of. */
export type FieldOptions = StringFieldOptions & NumberFieldOptions & { sort?: boolean };

export interface Field<TType extends FieldType = FieldType, TOptions extends FieldOptions = FieldOptions> {
	/** At runtime, the exact type, like `int32`, which types only know as a number type. */
	type: TType;
	/** Documents may leave out the field, also when it is in an array of objects, which may be empty. */
	optional: boolean;
	options: TOptions;
}

export type Fields = Record<string, Field>;

/** The documents of every collection have an `id`, which Typesense indexes itself. */
export type DocumentSchema = v.GenericSchema<{ id: string }, { id: string }>;

type Join<TPrefix extends string, TKey extends string> = TPrefix extends "" ? TKey : `${TPrefix}.${TKey}`;

interface Leaf<TPath extends string, TValue, TIsArray extends boolean> {
	path: TPath;
	value: TValue;
	isArray: TIsArray;
}

/** The paths that Typesense can index, through objects and arrays of objects, with the scalar value at each path. */
type LeavesOf<T, TPrefix extends string, TIsArray extends boolean> = T extends Geopoint
	? Leaf<TPrefix, Geopoint, TIsArray>
	: T extends ReadonlyArray<infer TItem>
		? LeavesOf<NonNullable<TItem>, TPrefix, true>
		: T extends string | number | boolean
			? Leaf<TPrefix, T, TIsArray>
			: T extends object
				? { [K in keyof T & string]-?: LeavesOf<NonNullable<T[K]>, Join<TPrefix, K>, TIsArray> }[keyof T & string]
				: never;

type LeavesOfSchema<TSchema extends DocumentSchema> = Exclude<
	LeavesOf<v.InferInput<TSchema>, "", false>,
	{ path: "id" }
>;

type WithArray<TType extends string, TIsArray extends boolean> = true extends TIsArray ? `${TType}[]` : TType;

type FieldTypeOf<TLeaf extends Leaf<string, unknown, boolean>> = [TLeaf["value"]] extends [Geopoint]
	? WithArray<"geopoint", TLeaf["isArray"]>
	: [TLeaf["value"]] extends [string]
		? WithArray<"string", TLeaf["isArray"]>
		: [TLeaf["value"]] extends [number]
			? WithArray<NumberType, TLeaf["isArray"]>
			: [TLeaf["value"]] extends [boolean]
				? WithArray<"bool", TLeaf["isArray"]>
				: never;

/** The type of the field at a path of the document schema. */
export type FieldTypeAt<TSchema extends DocumentSchema, TPath extends string> = FieldTypeOf<
	Extract<LeavesOfSchema<TSchema>, { path: TPath }>
>;

/** The fields to index, by their path in the document schema. Documents keep all other fields, without indexing them. */
export type FieldsOptions<TSchema extends DocumentSchema> = {
	[TPath in LeavesOfSchema<TSchema>["path"]]?: FieldOptionsOf<FieldTypeAt<TSchema, TPath>>;
};

type IsSortable<TField extends Field> =
	TField extends Field<"string">
		? TField["options"] extends { sort: true }
			? true
			: false
		: TField extends Field<NumberType | "bool">
			? TField["options"] extends { sort: false }
				? false
				: true
			: false;

type KeysWhere<TFields extends Fields, TCondition extends Field> = {
	[K in keyof TFields & string]: TFields[K] extends TCondition ? K : never;
}[keyof TFields & string];

/** Fields that a query can search. */
export type QueryField<TFields extends Fields> = KeysWhere<TFields, Field<"string" | "string[]">>;

/** String fields with `infix: true`, which queries can match in the middle of a word. */
export type InfixField<TFields extends Fields> = KeysWhere<TFields, Field<"string" | "string[]", { infix: true }>>;

export type FacetField<TFields extends Fields> = KeysWhere<TFields, Field<FieldType, { facet: true }>>;

export type SortField<TFields extends Fields> = {
	[K in keyof TFields & string]: IsSortable<TFields[K]> extends true ? K : never;
}[keyof TFields & string];

export type GeopointField<TFields extends Fields> = KeysWhere<TFields, Field<"geopoint" | "geopoint[]">>;

export type StringField<TFields extends Fields> = KeysWhere<TFields, Field<"string" | "string[]">>;

export type NumberField<TFields extends Fields> = KeysWhere<TFields, Field<NumberType | `${NumberType}[]`>>;

export type BoolField<TFields extends Fields> = KeysWhere<TFields, Field<"bool" | "bool[]">>;

/** Fields that a filter can compare with values, which excludes geopoints, which are filtered by distance. */
export type FilterField<TFields extends Fields> = StringField<TFields> | NumberField<TFields> | BoolField<TFields>;

/** Any collection, which clients accept, and every collection of `defineCollection()` is assignable to. */
export type CollectionMetadata = Readonly<Record<string, unknown>>;

export interface Collection {
	documentSchema: DocumentSchema;
	fields: Fields;
	queryFields: ReadonlyArray<string>;
	facetFields: ReadonlyArray<string>;
	sortFields: ReadonlyArray<string>;
	filterFields: ReadonlyArray<string>;
	/** Checked against the fields in `defineCollection()`, so here a plain string. */
	defaultSortingField?: string;
	tokenSeparators?: ReadonlyArray<string>;
	symbolsToIndex?: ReadonlyArray<string>;
	synonymSets?: ReadonlyArray<string>;
	metadata?: CollectionMetadata;
}

export interface CollectionOf<TSchema extends DocumentSchema, TFields extends Fields> extends Collection {
	/** Types the documents to index, and validates the documents in search results. */
	documentSchema: TSchema;
	fields: TFields;
	/** The fields of each kind, like for the options of a select, or `v.picklist()` in search params. */
	queryFields: ReadonlyArray<QueryField<TFields>>;
	facetFields: ReadonlyArray<FacetField<TFields>>;
	sortFields: ReadonlyArray<SortField<TFields>>;
	filterFields: ReadonlyArray<FilterField<TFields>>;
}

/** What Typesense stores, and the indexing client accepts. */
export type DocumentInputOf<TCollection extends Collection> = v.InferInput<TCollection["documentSchema"]>;

/** What search results contain, after validation, which may transform values, like a date string to a `Date`. */
export type DocumentOf<TCollection extends Collection> = v.InferOutput<TCollection["documentSchema"]>;

/** Top-level fields of the document schema, also those that are not indexed, other than `id`. */
export type TopLevelField<TCollection extends Collection> = Exclude<keyof DocumentInputOf<TCollection> & string, "id">;

/** Top-level fields that hits can include, also `id` alone, like the ids for a sitemap. */
export type IncludeField<TCollection extends Collection> = keyof DocumentInputOf<TCollection> & string;

/** The fields that hits include or exclude, which the type of their documents picks or omits. */
export type FieldSelection<TExclude extends string, TInclude extends string> = [TInclude] extends [never]
	? [TExclude] extends [never]
		? never
		: { exclude: TExclude }
	: { include: TInclude };

export type HitDocument<TCollection extends Collection, TSelect> = [TSelect] extends [never]
	? DocumentOf<TCollection>
	: TSelect extends { include: infer TInclude extends string }
		? Pick<DocumentOf<TCollection>, Extract<"id" | TInclude, keyof DocumentOf<TCollection>>>
		: TSelect extends { exclude: infer TExclude extends string }
			? Omit<DocumentOf<TCollection>, TExclude>
			: never;

type FieldsOf<TSchema extends DocumentSchema, TOptions extends FieldsOptions<TSchema>> = {
	[TPath in keyof TOptions & string]: Field<FieldTypeAt<TSchema, TPath>, NonNullable<TOptions[TPath]>>;
};

export interface CollectionOptions<TSchema extends DocumentSchema, TOptions extends FieldsOptions<TSchema>> {
	documentSchema: TSchema;
	/** Paths that are not in the document schema are rejected, like a misspelled field. */
	fields: TOptions & Record<Exclude<keyof TOptions, LeavesOfSchema<TSchema>["path"]>, never>;
	/** Sorts results with the same relevance, by default by the order in which documents were indexed. */
	defaultSortingField?: Exclude<SortField<FieldsOf<TSchema, TOptions>>, StringField<FieldsOf<TSchema, TOptions>>>;
	/** Characters that separate words, in addition to spaces, like `-` to find "Baden" in "Baden-Baden". */
	tokenSeparators?: ReadonlyArray<string>;
	/** Characters that are indexed, rather than removed, like `+` to tell "C" from "C++". */
	symbolsToIndex?: ReadonlyArray<string>;
	/** Names of the synonym sets that searches use, created with the admin client. */
	synonymSets?: ReadonlyArray<string>;
	/** Stored with the collection, like a description, for those who manage the Typesense server. */
	metadata?: CollectionMetadata;
}

export class FieldSchemaError extends Error {
	override readonly name = "FieldSchemaError";
}

/** Valibot schemas, which are only read along the paths of indexed fields. */
interface SchemaNode {
	type: string;
	wrapped?: SchemaNode;
	entries?: Record<string, SchemaNode>;
	item?: SchemaNode;
	items?: ReadonlyArray<SchemaNode>;
	options?: ReadonlyArray<unknown> | Record<string, unknown>;
	literal?: unknown;
	pipe?: ReadonlyArray<{ type: string }>;
}

const optionalTypes = new Set(["exact_optional", "nullable", "nullish", "optional", "undefinedable"]);

const objectTypes = new Set(["loose_object", "object", "object_with_rest", "strict_object"]);

const stringTypes = new Set(["picklist", "enum", "literal"]);

interface Unwrapped {
	node: SchemaNode;
	isOptional: boolean;
}

function unwrap(node: SchemaNode): Unwrapped {
	let current = node;
	let isOptional = false;

	while (optionalTypes.has(current.type) && current.wrapped != null) {
		isOptional = true;
		current = current.wrapped;
	}

	return { node: current, isOptional };
}

function isStringLike(node: SchemaNode): boolean {
	if (node.type === "string") {
		return true;
	}

	if (!stringTypes.has(node.type)) {
		return false;
	}

	const values = node.type === "literal" ? [node.literal] : Object.values(node.options ?? {});

	return values.length > 0 && values.every((value) => typeof value === "string");
}

function isGeopoint(node: SchemaNode): boolean {
	return (
		node.type === "tuple" && node.items?.length === 2 && node.items.every((item) => unwrap(item).node.type === "number")
	);
}

function getScalarType(node: SchemaNode, path: string, options: FieldOptions): string {
	if (isStringLike(node)) {
		return "string";
	}

	if (node.type === "number") {
		const isInteger = node.pipe?.some((action) => action.type === "integer") === true;

		return options.type ?? (isInteger ? "int64" : "float");
	}

	if (node.type === "boolean") {
		return "bool";
	}

	if (isGeopoint(node)) {
		return "geopoint";
	}

	throw new FieldSchemaError(`Cannot index "${path}" with a schema of type "${node.type}".`);
}

/** Resolves the type of an indexed field from the document schema, by its path through objects and arrays. */
function resolveField(schema: SchemaNode, path: string, options: FieldOptions): Field {
	let { node, isOptional } = unwrap(schema);
	let isArray = false;

	for (const key of path.split(".")) {
		if (node.type === "array" && node.item != null) {
			/** Typesense rejects a required field in an array of objects, when the array is empty. */
			isArray = true;
			isOptional = true;
			({ node } = unwrap(node.item));
		}

		const child = objectTypes.has(node.type) ? node.entries?.[key] : undefined;

		if (child == null) {
			throw new FieldSchemaError(`Cannot find "${path}" in the document schema.`);
		}

		const unwrapped = unwrap(child);
		node = unwrapped.node;
		isOptional ||= unwrapped.isOptional;
	}

	if (node.type === "array" && node.item != null && !isGeopoint(node)) {
		isArray = true;
		({ node } = unwrap(node.item));
	}

	const type = getScalarType(node, path, options);

	return { type: (isArray ? `${type}[]` : type) as FieldType, optional: isOptional, options };
}

function isSortable(field: Field): boolean {
	switch (field.type) {
		case "string": {
			return field.options.sort === true;
		}
		case "float":
		case "int32":
		case "int64":
		case "bool": {
			return field.options.sort !== false;
		}
		case "string[]":
		case "float[]":
		case "int32[]":
		case "int64[]":
		case "bool[]":
		case "geopoint":
		case "geopoint[]": {
			return false;
		}
	}
}

function isStringType(type: FieldType): boolean {
	return type === "string" || type === "string[]";
}

/**
 * Defines a collection by the schema of its documents, and the paths of the fields to index, whose Typesense types are
 * derived from the schema. Searches use it for the fields that they can query, filter, facet and sort by, and to type
 * and validate the documents in their results.
 */
export function defineCollection<const TSchema extends DocumentSchema, const TOptions extends FieldsOptions<TSchema>>(
	options: CollectionOptions<TSchema, TOptions>,
): CollectionOf<TSchema, FieldsOf<TSchema, TOptions>> {
	const { documentSchema, fields: fieldsOptions, ...collectionOptions } = options;

	const fields: Fields = {};
	for (const [path, fieldOptions] of Object.entries<FieldOptions>(fieldsOptions)) {
		fields[path] = resolveField(documentSchema, path, fieldOptions);
	}

	const entries = Object.entries(fields);
	const pathsWhere = (predicate: (field: Field) => boolean) =>
		entries.filter(([, field]) => predicate(field)).map(([path]) => path);

	/** The lists match the types of each kind, which are derived from the same options. */
	return {
		...collectionOptions,
		documentSchema,
		fields,
		queryFields: pathsWhere((field) => isStringType(field.type)),
		facetFields: pathsWhere((field) => field.options.facet === true),
		sortFields: pathsWhere(isSortable),
		filterFields: pathsWhere((field) => !field.type.startsWith("geopoint")),
	} as unknown as CollectionOf<TSchema, FieldsOf<TSchema, TOptions>>;
}

/**
 * Validates documents with only the included fields and `id`, or without the excluded ones, like Typesense returns
 * them. Needs an object schema of the documents.
 */
export function selectDocumentSchema(
	collection: Collection,
	selection: { includeFields?: ReadonlyArray<string>; excludeFields?: ReadonlyArray<string> },
): v.GenericSchema {
	const schema = collection.documentSchema;
	const includeFields = selection.includeFields ?? [];
	const [firstExcluded, ...excludeFields] = selection.excludeFields ?? [];

	if (firstExcluded == null && includeFields.length === 0) {
		return schema;
	}

	if (!objectTypes.has(schema.type)) {
		throw new TypeError("Including or excluding fields needs an object schema of the documents.");
	}

	const objectSchema = schema as unknown as v.ObjectSchema<v.ObjectEntries, undefined>;

	return firstExcluded == null
		? v.pick(objectSchema, ["id", ...includeFields.filter((field) => field !== "id")])
		: v.omit(objectSchema, [firstExcluded, ...excludeFields]);
}

/** The request body that creates the collection. */
export function getCollectionSchema(name: string, collection: Collection): Record<string, unknown> {
	const paths = Object.keys(collection.fields);

	return {
		name,
		fields: Object.entries(collection.fields).map(([path, field]) => {
			const { type: _type, ...options } = field.options;

			return Object.assign({ name: path, type: field.type }, field.optional ? { optional: true } : undefined, options);
		}),
		/** Indexes fields in nested objects, which documents then keep as objects. */
		...(paths.some((path) => path.includes(".")) ? { enable_nested_fields: true } : undefined),
		default_sorting_field: collection.defaultSortingField,
		token_separators: collection.tokenSeparators,
		symbols_to_index: collection.symbolsToIndex,
		synonym_sets: collection.synonymSets,
		metadata: collection.metadata,
	};
}
