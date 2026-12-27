/**
 * An item drawer's place in the URL (ADR-0046, ADR-0058): `?add=<kind>` opens the drawer that creates
 * an item, `?edit=<kind>` the one that edits the item the page has open, so a link opens it and the
 * browser's Back closes it. Every other parameter is kept, both on opening and on closing. Pure, so
 * the server and the client read and write them alike (`add-param.ts`, `edit-param.ts`).
 */
export type DrawerParam = 'add' | 'edit';
/** The item an Edit drawer edits, where the page shows several of its kind (Pension's Holders). */
export const ITEM_PARAM = 'item';
const DRAWER_PARAMS: readonly string[] = ['add', 'edit', ITEM_PARAM];

/** A query: a string (with or without its `?`) or search params (`useSearchParams()` fits). */
export type QueryLike = string | URLSearchParams;

/** Parameters set (a string) or removed (null) on the way. */
export type ParamChanges = Readonly<Record<string, string | null>>;

function hrefOf(pathname: string, params: URLSearchParams): string {
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** The page's URL with the drawer for `kind` open, in place of any other drawer. */
export function openDrawerHref(
  pathname: string,
  query: QueryLike,
  param: DrawerParam,
  kind: string,
): string {
  const params = new URLSearchParams(query);
  for (const other of DRAWER_PARAMS) if (other !== param) params.delete(other);
  params.set(param, kind);
  return hrefOf(pathname, params);
}

/** The page's URL with the drawer closed, `changes` applied, such as selecting the new item. */
export function closeDrawerHref(
  pathname: string,
  query: QueryLike,
  param: DrawerParam,
  changes: ParamChanges = {},
): string {
  const params = new URLSearchParams(query);
  params.delete(param);
  params.delete(ITEM_PARAM);
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) params.delete(name);
    else params.set(name, value);
  }
  return hrefOf(pathname, params);
}
