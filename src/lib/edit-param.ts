import { closeDrawerHref, openDrawerHref, type ParamChanges, type QueryLike } from './drawer-param';

/**
 * The Edit drawer's place in the URL (ADR-0058): `?edit=<kind>` opens the drawer that edits the item
 * the page has open (`?rule=`, a Transaction's `?selected=` or its own page).
 */
export const EDIT_PARAM = 'edit';

/** Every kind of item an Edit drawer edits, as written in `?edit=`. */
export const EDIT_KINDS = ['manual-transaction', 'rule'] as const;

export type EditKind = (typeof EDIT_KINDS)[number];

/** The kind the query opens, or null when it opens none (no `edit`, or a kind unknown here). */
export function readEditKind(query: QueryLike): EditKind | null {
  const value = new URLSearchParams(query).get(EDIT_PARAM);
  return EDIT_KINDS.find((kind) => kind === value) ?? null;
}

/** The page's URL with the Edit drawer for `kind` open, its other parameters kept. */
export function editHref(pathname: string, query: QueryLike, kind: EditKind): string {
  return openDrawerHref(pathname, query, EDIT_PARAM, kind);
}

/** The page's URL with no Edit drawer open, `changes` applied. */
export function closeEditHref(
  pathname: string,
  query: QueryLike,
  changes: ParamChanges = {},
): string {
  return closeDrawerHref(pathname, query, EDIT_PARAM, changes);
}
