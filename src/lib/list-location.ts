import { isPeriodPreset, type PeriodPreset } from '@/lib/analytics/period';
import { parseListOrder, type ListOrder } from '@/lib/spend-order';

/**
 * What the Tags and Payees pages' URLs keep alike, beside the Tag or Payee opened: the list's
 * filter and order, and the page's own Period. The Payees page, a map, leaves the order out.
 */
export interface ListLocation {
  /** The list's filter (`?q=`). */
  query?: string;
  /** The list's order (`?sort=`); A-Z when absent. */
  sort?: ListOrder;
  /** The page's own Period (`?period=`), apart from Analytics'; the page's default when absent. */
  period?: PeriodPreset;
}

/** The same with every part read. */
export type ListPageLocation = Required<ListLocation>;

/** What a page's URL leaves out: its own order and Period. */
export interface ListDefaults {
  sort: string;
  period: PeriodPreset;
}

/** A page's search parameters, as Next gives them. */
export type PageParams = Readonly<Record<string, string | string[] | undefined>>;

/** A parameter given once; undefined when missing or repeated. */
export function singleParam(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/** The URL parameters of the entry opened (by its parameter's name) and the list; defaults are left out. */
export function listSearchParams(
  [selectedName, selectedId]: readonly [name: string, id: string | undefined],
  { query, sort, period }: Omit<ListLocation, 'sort'> & { sort?: string },
  defaults: ListDefaults,
): URLSearchParams {
  return new URLSearchParams([
    ...(selectedId ? [[selectedName, selectedId]] : []),
    ...(query ? [['q', query]] : []),
    ...(sort && sort !== defaults.sort ? [['sort', sort]] : []),
    ...(period && period !== defaults.period ? [['period', period]] : []),
  ]);
}

/** The list's part of a URL: a missing, unknown or repeated part reads as its default. */
export function listLocationOf(
  { q, sort, period }: PageParams,
  defaultPeriod: PeriodPreset,
): ListPageLocation {
  return {
    query: singleParam(q) ?? '',
    sort: parseListOrder(sort),
    period: isPeriodPreset(period) ? period : defaultPeriod,
  };
}

/** A form's text fields as page parameters, to read the location its hidden fields carry. */
export function paramsOfForm(formData: FormData): PageParams {
  return Object.fromEntries(
    [...formData].filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
}
