/**
 * The Add drawer's place in the URL (ADR-0046): `?add=<kind>` opens the drawer that creates that
 * kind of item on the page, so a link opens it directly and the browser's Back closes it. Every
 * other query parameter (`date`, `kind`, `selected`, filters) is kept on open and on close. Pure,
 * so the server, the Add button and the Add drawer read and write it alike.
 */

/** The query parameter naming the open Add drawer. */
export const ADD_PARAM = 'add';

/** Every kind of item an Add drawer creates, as written in `?add=`. */
export const ADD_KINDS = [
  'bank',
  'account',
  'manual-transaction',
  'balance-snapshot',
  'mortgage',
  'tranche',
  'real-estate',
  'valuation',
  'holder',
  'pension-asset',
  'pension-asset-value',
  'life-policy',
  'life-policy-value',
  'category',
  'category-group',
  'tag',
  'payee',
  'rule',
  'tax-group',
] as const;

export type AddKind = (typeof ADD_KINDS)[number];

/** A query: a string (with or without its `?`) or search params (`useSearchParams()` fits). */
export type QueryLike = string | URLSearchParams;

/** True when `value` is a kind an Add drawer creates. */
export function isAddKind(value: unknown): value is AddKind {
  return (ADD_KINDS as readonly unknown[]).includes(value);
}

/** The kind the query opens, or null when it opens none (no `add`, or a kind unknown here). */
export function readAddKind(query: QueryLike): AddKind | null {
  const value = new URLSearchParams(query).get(ADD_PARAM);
  return isAddKind(value) ? value : null;
}

function hrefOf(pathname: string, params: URLSearchParams): string {
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** The page's URL with the Add drawer for `kind` open, its other parameters kept. */
export function addHref(pathname: string, query: QueryLike, kind: AddKind): string {
  const params = new URLSearchParams(query);
  params.set(ADD_PARAM, kind);
  return hrefOf(pathname, params);
}

/**
 * The page's URL with no Add drawer open, its other parameters kept. `changes` sets parameters
 * (a string) or removes them (null) on the way, such as selecting the item just created.
 */
export function closeAddHref(
  pathname: string,
  query: QueryLike,
  changes: Readonly<Record<string, string | null>> = {},
): string {
  const params = new URLSearchParams(query);
  params.delete(ADD_PARAM);
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) params.delete(name);
    else params.set(name, value);
  }
  return hrefOf(pathname, params);
}
