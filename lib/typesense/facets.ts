import type { FacetField, Field, Fields, NumberField, StringField } from "#/lib/typesense/collection.ts";
import { type Filter, type FilterBuilder, FilterValueError, type Range } from "#/lib/typesense/filter.ts";
import type { HighlightSegment } from "#/lib/typesense/highlight.ts";

export type StringFacetField<TFields extends Fields> = FacetField<TFields> & StringField<TFields>;

export type NumberFacetField<TFields extends Fields> = FacetField<TFields> & NumberField<TFields>;

/** Typesense includes the lower bound and excludes the upper one, and rejects ranges with gaps between them. */
export type FacetRange = { gte: number; lt?: number } | { gte?: number; lt: number };

/** Labels are keys, which the app translates, because Typesense cannot escape them. */
export type FacetRanges = Readonly<Record<string, FacetRange>>;

export type FacetBy<TFields extends Fields> =
	| FacetField<TFields>
	/** Values in alphabetical order, rather than by count. */
	| { field: StringFacetField<TFields>; sort: "alpha"; order?: "asc" | "desc" }
	/** Counts of documents in each range, by its label. */
	| { field: NumberFacetField<TFields>; ranges: FacetRanges };

export type FacetKey<TFacet> = TFacet extends string ? TFacet : TFacet extends { field: infer TKey } ? TKey : never;

type FacetValue<TFacet, TKey> = [Extract<TFacet, { field: TKey; ranges: FacetRanges }>] extends [never]
	? string
	: keyof Extract<TFacet, { field: TKey; ranges: FacetRanges }>["ranges"] & string;

export interface FacetCount<TValue extends string = string> {
	/** Also for numbers, as Typesense returns them, and the label of a range. */
	value: TValue;
	count: number;
	/** Only for the field of `facetQuery`. */
	highlight?: Array<HighlightSegment>;
}

export type Facets<TFacet> = {
	[K in FacetKey<TFacet> & string]: Array<FacetCount<FacetValue<TFacet, K>>>;
};

/** Of the documents that match, like the bounds of a slider. */
export interface FacetStats {
	min: number;
	max: number;
	avg: number;
	sum: number;
}

/** Filters the values of a facet by a prefix, like a search box for the values of a facet with many. */
export interface FacetQuery<TField extends string> {
	field: TField;
	/** Text that users type, which Typesense reads as words, so it needs no escaping. Empty matches all values. */
	prefix: string;
}

/**
 * `and` matches documents with all selected values, so the counts include the selection, and show what remains when
 * adding a value. `or` matches documents with one of them, so the counts leave out the selection of the facet, and show
 * what adding a value would add.
 */
export type FacetMode = "and" | "or";

interface ValueFacet<TValue> {
	mode: FacetMode;
	selected?: ReadonlyArray<TValue>;
}

/** The selected labels of a range facet, which documents match one of. */
interface RangeFacet {
	ranges: FacetRanges;
	selected?: ReadonlyArray<string>;
}

type FacetOf<TFields extends Fields, TKey extends string> =
	TKey extends StringFacetField<TFields>
		? ValueFacet<string> & { sort?: "alpha"; order?: "asc" | "desc" }
		: TKey extends NumberFacetField<TFields>
			? ValueFacet<number> | RangeFacet
			: ValueFacet<boolean>;

export type FacetsOf<TFields extends Fields> = { [K in FacetField<TFields>]?: FacetOf<TFields, K> };

/** Rejects selected labels that are not ranges of the facet. */
export type CheckedFacets<TFacets> = {
	[K in keyof TFacets]: TFacets[K] extends { ranges: infer TRanges }
		? { selected?: ReadonlyArray<keyof TRanges & string> }
		: unknown;
};

/** The facets as `facetBy` of a search, which types the facets of the result. */
export type FacetByOf<TFacets> = {
	[K in keyof TFacets & string]: TFacets[K] extends { ranges: infer TRanges } ? { field: K; ranges: TRanges } : K;
}[keyof TFacets & string];

/** Fields of any collection, which every condition accepts, because `never` is assignable to each field type. */
export type AnyFields = Record<string, Field<never>>;

/** Any facet of any collection, which the implementation handles without the types of its fields. */
export interface AnyFacet {
	mode?: FacetMode;
	selected?: ReadonlyArray<string | number | boolean>;
	sort?: "alpha";
	order?: "asc" | "desc";
	ranges?: FacetRanges;
}

export type AnyFacetBy = string | { field: string; sort?: "alpha"; order?: "asc" | "desc"; ranges?: FacetRanges };

const labelPattern = /^[\p{L}\p{N}_-]+$/u;

function formatBound(bound: number | undefined): string {
	if (bound == null) {
		return "";
	}

	if (!Number.isFinite(bound)) {
		throw new FilterValueError(`Cannot count a range with ${String(bound)}.`);
	}

	return String(bound);
}

export function formatFacetBy(facetBy: AnyFacetBy): string {
	if (typeof facetBy === "string") {
		return facetBy;
	}

	if (facetBy.ranges != null) {
		const ranges = Object.entries(facetBy.ranges).map(([label, range]) => {
			if (!labelPattern.test(label)) {
				throw new FilterValueError(`Cannot count a range with the label "${label}".`);
			}

			return `${label}:[${formatBound(range.gte)}, ${formatBound(range.lt)}]`;
		});

		return `${facetBy.field}(${ranges.join(", ")})`;
	}

	if (facetBy.sort === "alpha") {
		return `${facetBy.field}(sort_by:_alpha:${facetBy.order ?? "asc"})`;
	}

	return facetBy.field;
}

export function getFacetBy(field: string, facet: AnyFacet): AnyFacetBy {
	return { field, sort: facet.sort, order: facet.order, ranges: facet.ranges };
}

/** The filter of the selected values of a facet, or `null` without a selection. */
export function getFacetCondition(f: FilterBuilder<AnyFields>, field: string, facet: AnyFacet): Filter | null {
	const selected = facet.selected ?? [];

	if (selected.length === 0) {
		return null;
	}

	if (facet.ranges != null) {
		const { ranges } = facet;

		return f.or(
			...selected.map((label) => {
				const range = ranges[String(label)];

				if (range == null) {
					throw new FilterValueError(`The facet "${field}" has no range "${String(label)}".`);
				}

				return f.range(field, range as Range);
			}),
		);
	}

	/** Typesense compares the values with those of the field, which the types of the facet check. */
	const values = selected as ReadonlyArray<string>;

	return facet.mode === "and" ? f.and(...values.map((value) => f.eq(field, value))) : f.in(field, values);
}

/** Facets that need their own search for their counts, without their own selection. */
export function isDisjunctive(facet: AnyFacet): boolean {
	return (facet.ranges != null || facet.mode === "or") && (facet.selected?.length ?? 0) > 0;
}
