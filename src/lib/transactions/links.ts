import { originToParams, type DrillOrigin } from '@/lib/reporting/drill-origin';
import { withQuery } from '@/lib/with-query';

export { withQuery };

/**
 * The Transactions list's URL: its search fields (a GET form), as the list reads them
 * (`src/app/transactions/search.ts`) and as any link to it from elsewhere sets them.
 */

export const SEARCH_FIELDS = [
  'from',
  'to',
  'accountId',
  'amountMin',
  'amountMax',
  'direction',
  'text',
  'status',
  'payeeId',
  'categoryId',
  'groupId',
  'tagId',
  'groupType',
  'unclassified',
  'transfer',
  'fxRate',
] as const;

export type SearchField = (typeof SEARCH_FIELDS)[number];

export type SearchValues = Record<SearchField, string>;

/**
 * The search values of a list, with the page whose figure opened it. That is no filter, but it
 * travels with them, so that every link of the list keeps the way back.
 */
export type ListValues = SearchValues & { origin?: DrillOrigin };

/** Search values with only `values` set, every other field blank. */
export function searchValues(values: Partial<SearchValues>): SearchValues {
  const blank = Object.fromEntries(SEARCH_FIELDS.map((field) => [field, ''])) as SearchValues;
  return { ...blank, ...values };
}

/** The non-blank search values as URL parameters. */
export function filterParams(values: ListValues): URLSearchParams {
  const { origin: _origin, ...filters } = values;
  return new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
}

/** The parameters of a page over the list: any `leading` ones, its filters, and its way back. */
export function listParams(values: ListValues, leading: [string, string][] = []): URLSearchParams {
  const origin = values.origin ? originToParams(values.origin) : [];
  return new URLSearchParams([...leading, ...filterParams(values), ...origin]);
}

/** The list URL for these search values on a given page, optionally with a Transaction open in the Transaction drawer. */
export function transactionsHref(values: ListValues, page = 1, selected = ''): string {
  const query = listParams(values);
  if (page > 1) query.set('page', String(page));
  if (selected) query.set('selected', selected);
  return withQuery('/transactions', query);
}
