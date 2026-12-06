import type {
	BoolField,
	Fields,
	Geopoint,
	GeopointField,
	NumberField,
	StringField,
} from "#/lib/typesense/collection.ts";

declare const filterBrand: unique symbol;

/** A `filter_by` expression, created with a `FilterBuilder`, which escapes values. */
export type Filter = string & { readonly [filterBrand]: true };

/** Conditions that are `null`, `undefined` or `false` are left out, like `tags.length > 0 && f.in("tags", tags)`. */
export type Condition = Filter | false | null | undefined;

type ValueOf<TFields extends Fields, TField extends string> = TField extends StringField<TFields> | "id"
	? string
	: TField extends NumberField<TFields>
		? number
		: boolean;

/** Also the `id` of documents, which Typesense indexes itself. */
type ValueField<TFields extends Fields> = StringField<TFields> | NumberField<TFields> | BoolField<TFields> | "id";

type LowerBound = { gt: number; gte?: never } | { gte: number; gt?: never };

type UpperBound = { lt: number; lte?: never } | { lte: number; lt?: never };

/**
 * At most one lower and one upper bound, and at least one bound. `gte` and `lte` include the value, `gt` and `lt`
 * don't.
 */
export type Range =
	| (LowerBound & (UpperBound | { lt?: never; lte?: never }))
	| ({ gt?: never; gte?: never } & UpperBound);

export interface FilterBuilder<TFields extends Fields> {
	/** The whole value is equal, ignoring case. For an array field, matches documents where one of the values is equal. */
	eq: <TField extends ValueField<TFields>>(field: TField, value: ValueOf<TFields, TField>) => Filter;
	/** Matches one of the values. Throws for an empty list, which would match nothing, or everything. */
	in: <TField extends ValueField<TFields>>(field: TField, values: ReadonlyArray<ValueOf<TFields, TField>>) => Filter;
	/** Also matches documents without the field, like those that leave out an optional field. */
	notEq: <TField extends ValueField<TFields>>(field: TField, value: ValueOf<TFields, TField>) => Filter;
	/** Also matches documents without the field. Throws for an empty list, like `in`. */
	notIn: <TField extends ValueField<TFields>>(field: TField, values: ReadonlyArray<ValueOf<TFields, TField>>) => Filter;
	/** The value contains all words, in any order, ignoring case. */
	match: (field: StringField<TFields>, value: string) => Filter;
	/** The value contains all words of one of the values. Throws for an empty list, like `in`. */
	matchAny: (field: StringField<TFields>, values: ReadonlyArray<string>) => Filter;
	/**
	 * The opposite of `match`: the value does not contain all words, so it may contain some of them. Also matches
	 * documents without the field.
	 */
	notMatch: (field: StringField<TFields>, value: string) => Filter;
	/**
	 * The whole value starts with the prefix, ignoring case. Typesense only reads prefixes without backticks, so they may
	 * only contain letters, numbers and spaces between words, and other characters throw a `FilterValueError`.
	 */
	startsWith: (field: StringField<TFields>, prefix: string) => Filter;
	/** A word of the value starts with the prefix, which may only contain the characters of `startsWith`. */
	wordStartsWith: (field: StringField<TFields>, prefix: string) => Filter;
	range: (field: NumberField<TFields>, range: Range) => Filter;
	/** Within the radius around a point of latitude and longitude. */
	near: (field: GeopointField<TFields>, point: Geopoint, radius: { km: number } | { mi: number }) => Filter;
	/** Within the polygon of at least three points of latitude and longitude, in clockwise or counterclockwise order. */
	within: (
		field: GeopointField<TFields>,
		polygon: readonly [Geopoint, Geopoint, Geopoint, ...Array<Geopoint>],
	) => Filter;
	/** `null` without conditions. */
	and: (...conditions: ReadonlyArray<Condition>) => Filter | null;
	/** `null` without conditions. */
	or: (...conditions: ReadonlyArray<Condition>) => Filter | null;
	/**
	 * An expression that the builder cannot create, which must not contain user input.
	 *
	 * @see {@link https://typesense.org/docs/latest/api/search.html#filter-parameters}
	 */
	raw: (expression: string) => Filter;
}

export class FilterValueError extends Error {
	override readonly name = "FilterValueError";
}

function formatNumber(value: number): string {
	if (!Number.isFinite(value)) {
		throw new FilterValueError(`Cannot filter by ${String(value)}.`);
	}

	return String(value);
}

/** Backticks escape all other characters, but cannot be escaped themselves. */
function formatValue(value: string | number | boolean): string {
	if (typeof value === "number") {
		return formatNumber(value);
	}

	if (typeof value === "boolean") {
		return String(value);
	}

	if (value.includes("`")) {
		throw new FilterValueError("Cannot filter by a value that contains a backtick.");
	}

	return `\`${value}\``;
}

function formatValues(values: ReadonlyArray<string | number | boolean>): string {
	if (values.length === 0) {
		throw new FilterValueError("Cannot filter by an empty list of values.");
	}

	return `[${values.map((value) => formatValue(value)).join(", ")}]`;
}

/** Words of letters and numbers, separated by single spaces. */
const prefixPattern = /^[\p{L}\p{M}\p{N}]+(?: [\p{L}\p{M}\p{N}]+)*$/u;

/** For values that Typesense reads without backticks, like prefixes, which cannot be escaped. */
export function assertPlainWords(value: string): string {
	if (!prefixPattern.test(value)) {
		throw new FilterValueError("Cannot use a value with characters other than letters, numbers and spaces.");
	}

	return value;
}

function formatPrefix(prefix: string): string {
	return `${assertPlainWords(prefix)}*`;
}

function combine(operator: "&&" | "||", conditions: ReadonlyArray<Condition>): Filter | null {
	const filters = conditions.filter((condition) => typeof condition === "string");

	if (filters.length === 0) {
		return null;
	}

	if (filters.length === 1) {
		return filters[0]!;
	}

	return `(${filters.join(` ${operator} `)})` as Filter;
}

function createFilterBuilder<TFields extends Fields>(): FilterBuilder<TFields> {
	return {
		eq(field, value) {
			return `${field}:=${formatValue(value)}` as Filter;
		},
		in(field, values) {
			return `${field}:=${formatValues(values)}` as Filter;
		},
		notEq(field, value) {
			return `${field}:!=${formatValue(value)}` as Filter;
		},
		notIn(field, values) {
			return `${field}:!=${formatValues(values)}` as Filter;
		},
		match(field, value) {
			return `${field}:${formatValue(value)}` as Filter;
		},
		matchAny(field, values) {
			return `${field}:${formatValues(values)}` as Filter;
		},
		notMatch(field, value) {
			return `${field}:!${formatValue(value)}` as Filter;
		},
		startsWith(field, prefix) {
			return `${field}:=${formatPrefix(prefix)}` as Filter;
		},
		wordStartsWith(field, prefix) {
			return `${field}:${formatPrefix(prefix)}` as Filter;
		},
		range(field, range) {
			if (range.gte != null && range.lte != null) {
				return `${field}:[${formatNumber(range.gte)}..${formatNumber(range.lte)}]` as Filter;
			}

			const lower =
				range.gt != null ? `>${formatNumber(range.gt)}` : range.gte != null ? `>=${formatNumber(range.gte)}` : null;
			const upper =
				range.lt != null ? `<${formatNumber(range.lt)}` : range.lte != null ? `<=${formatNumber(range.lte)}` : null;

			/** The types require a bound. */
			return combine(
				"&&",
				[lower, upper].map((bound) => bound != null && (`${field}:${bound}` as Filter)),
			)!;
		},
		near(field, [latitude, longitude], radius) {
			const distance = "km" in radius ? `${formatNumber(radius.km)} km` : `${formatNumber(radius.mi)} mi`;

			return `${field}:(${formatNumber(latitude)}, ${formatNumber(longitude)}, ${distance})` as Filter;
		},
		within(field, polygon) {
			const points = polygon.map(([latitude, longitude]) => `${formatNumber(latitude)}, ${formatNumber(longitude)}`);

			return `${field}:(${points.join(", ")})` as Filter;
		},
		and(...conditions) {
			return combine("&&", conditions);
		},
		or(...conditions) {
			return combine("||", conditions);
		},
		raw(expression) {
			return `(${expression})` as Filter;
		},
	};
}

/** The builder does not depend on the fields at runtime, so one instance serves all collections. */
const builder = createFilterBuilder<Fields>();

export function getFilterBuilder<TFields extends Fields>(): FilterBuilder<TFields> {
	return builder as unknown as FilterBuilder<TFields>;
}

/** Calls a `filterBy` function, which receives the builder for the fields of the collection. */
export function buildFilter<TFields extends Fields>(
	filterBy: ((f: FilterBuilder<TFields>) => Condition) | undefined,
): Filter | null {
	const filter = filterBy?.(getFilterBuilder<TFields>());

	return typeof filter === "string" ? filter : null;
}
