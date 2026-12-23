import { MORTGAGES_PATH } from '../mortgages/links';
import { PENSION_PATH } from '../pension/links';

/** What the app's search names and its breadcrumbs lead to, Transactions apart. */
export type SearchItemKind =
  | 'account'
  | 'payee'
  | 'category'
  | 'group'
  | 'tag'
  | 'bank'
  | 'rule'
  | 'mortgage'
  | 'real-estate'
  | 'pension-asset'
  | 'life-policy';

export interface SearchItem {
  kind: SearchItemKind;
  id: string;
  name: string;
  /** What tells it apart: an Account's Bank and Currency, a Category's group; null for the rest. */
  detail: string | null;
  /** An Account's Bank, a Category's group. */
  parentId: string | null;
  /** An archived Account: named where it is open, but offered last. */
  isArchived: boolean;
}

/** The kinds whose Transactions the search shows before the item is opened. */
export const PREVIEW_KINDS = ['account', 'payee', 'category', 'group', 'tag'] as const;
export type PreviewKind = (typeof PREVIEW_KINDS)[number];

export const hasPreview = (kind: string): kind is PreviewKind =>
  (PREVIEW_KINDS as readonly string[]).includes(kind);

/** Where an item opens: its own page, or its list with it open. */
export function itemHref({ kind, id, parentId }: SearchItem): string {
  switch (kind) {
    case 'account':
      return `/accounts/${id}`;
    case 'payee':
      return `/payees?payee=${id}`;
    case 'category':
      return `/categories?group=${parentId}&category=${id}`;
    case 'group':
      return `/categories?group=${id}`;
    case 'tag':
      return `/tags?tag=${id}`;
    case 'bank':
      return `/banks?bank=${id}`;
    case 'rule':
      return `/rules?rule=${id}`;
    case 'mortgage':
      return `${MORTGAGES_PATH}/${id}`;
    case 'real-estate':
      return `${MORTGAGES_PATH}/real-estate/${id}`;
    case 'pension-asset':
      return `${PENSION_PATH}/assets/${id}`;
    case 'life-policy':
      return `${PENSION_PATH}/life-policies/${id}`;
  }
}
