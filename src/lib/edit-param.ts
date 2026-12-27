import {
  closeDrawerHref,
  ITEM_PARAM,
  openDrawerHref,
  type ParamChanges,
  type QueryLike,
} from './drawer-param';

/**
 * The Edit drawer's place in the URL (ADR-0058): `?edit=<kind>` opens the drawer that edits the item
 * the page has open (`?rule=`, a Transaction's `?selected=` or its own page). Where the page shows
 * several of the kind, `&item=<id>` says which.
 */
export const EDIT_PARAM = 'edit';

/** Every kind of item an Edit drawer edits, as written in `?edit=`. */
export const EDIT_KINDS = [
  'manual-transaction',
  'rule',
  'real-estate',
  'pension-asset',
  'life-policy',
  'holder',
  'payee',
  'tag',
  'category',
  'category-group',
  'bank',
  'tax-group',
  'account',
  'mortgage',
  'tranche',
] as const;

export type EditKind = (typeof EDIT_KINDS)[number];

/** Which Edit drawer: its kind, and the item's id where the page shows several of it. */
export interface EditTarget {
  kind: EditKind;
  itemId?: string;
}

/** Whether the query opens the Edit drawer of `target`. */
export function isEditOpen(query: QueryLike, { kind, itemId }: EditTarget): boolean {
  const params = new URLSearchParams(query);
  return params.get(EDIT_PARAM) === kind && (params.get(ITEM_PARAM) ?? undefined) === itemId;
}

/** The page's URL with the Edit drawer of `target` open, its other parameters kept. */
export function editHref(pathname: string, query: QueryLike, { kind, itemId }: EditTarget): string {
  const href = openDrawerHref(pathname, query, EDIT_PARAM, kind);
  return itemId === undefined ? href : `${href}&${ITEM_PARAM}=${encodeURIComponent(itemId)}`;
}

/** The page's URL with no Edit drawer open, `changes` applied. */
export function closeEditHref(
  pathname: string,
  query: QueryLike,
  changes: ParamChanges = {},
): string {
  return closeDrawerHref(pathname, query, EDIT_PARAM, changes);
}
