import type { IconName } from '../icon';
import { FOOTER_LINKS, NAV_GROUPS, isActive, type NavLink } from '../navigation';

/** PROTOTYPE: throwaway. What the shell's search finds, and the trail its breadcrumbs draw. */
export type EntryKind =
  | 'page'
  | 'account'
  | 'payee'
  | 'category'
  | 'group'
  | 'tag'
  | 'bank'
  | 'rule'
  | 'mortgage'
  | 'transaction'
  | 'action';

export interface SearchEntry {
  kind: EntryKind;
  id: string;
  label: string;
  detail: string;
  href: string;
  /** Only on a Transaction. */
  text?: string;
  date?: string;
  amountMinor?: number;
  currency?: string;
  accountId?: string;
  payeeId?: string | null;
  categoryId?: string | null;
  groupId?: string | null;
  bankId?: string;
  tagIds?: string[] | null;
}

export const KIND_LABEL: Record<EntryKind, string> = {
  page: 'Pages',
  account: 'Accounts',
  payee: 'Payees',
  category: 'Categories',
  group: 'Category groups',
  tag: 'Tags',
  bank: 'Banks',
  rule: 'Rules',
  mortgage: 'Mortgages',
  transaction: 'Transactions',
  action: 'Actions',
};

export const KIND_ICON: Record<EntryKind, IconName> = {
  page: 'expand',
  account: 'accounts',
  payee: 'payees',
  category: 'categories',
  group: 'categories',
  tag: 'tags',
  bank: 'banks',
  rule: 'rules',
  mortgage: 'mortgages',
  transaction: 'transactions',
  action: 'plus',
};

export const NAV_LINKS: NavLink[] = [
  ...NAV_GROUPS.flatMap((group) => group.links),
  ...FOOTER_LINKS,
];

export const PAGE_ENTRIES: SearchEntry[] = NAV_LINKS.map((link) => ({
  kind: 'page',
  id: link.href,
  label: link.label,
  detail: NAV_GROUPS.find((group) => group.links.includes(link))?.label ?? 'App',
  href: link.href,
}));

export const ACTION_ENTRIES: SearchEntry[] = (
  [
    ['Add Payee', '/payees?add=payee'],
    ['Add Category', '/categories?add=category'],
    ['Add Tag', '/tags?add=tag'],
    ['Add Rule', '/rules?add=rule'],
    ['Add Account', '/accounts?add=account'],
    ['Add Bank', '/banks?add=bank'],
  ] as const
).map(([label, href]) => ({ kind: 'action', id: href, label, detail: 'Action', href }));

export const iconOf = (entry: SearchEntry): IconName =>
  entry.kind === 'page'
    ? (NAV_LINKS.find((link) => link.href === entry.href)?.icon ?? 'expand')
    : KIND_ICON[entry.kind];

const normalize = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const haystack = (entry: SearchEntry): string => {
  const amount = entry.amountMinor === undefined ? '' : (entry.amountMinor / 100).toFixed(2);
  return normalize(
    `${entry.label} ${entry.detail} ${entry.text ?? ''} ${entry.date ?? ''} ${amount}`,
  );
};

/** The entries holding every word of `query`, those whose name starts with it first. */
export function findEntries(entries: SearchEntry[], query: string): SearchEntry[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return entries;
  const rank = (entry: SearchEntry): number => {
    const label = normalize(entry.label);
    if (label.startsWith(words[0]!)) return 0;
    return label.includes(words[0]!) ? 1 : 2;
  };
  return entries
    .filter((entry) => words.every((word) => haystack(entry).includes(word)))
    .toSorted((a, b) => rank(a) - rank(b));
}

export interface EntryGroup {
  kind: EntryKind;
  entries: SearchEntry[];
  total: number;
}

const GROUP_ORDER: EntryKind[] = [
  'page',
  'account',
  'payee',
  'category',
  'group',
  'tag',
  'bank',
  'mortgage',
  'rule',
  'transaction',
  'action',
];

/** By kind, at most `limit` of each. */
export function groupEntries(entries: SearchEntry[], limit: number): EntryGroup[] {
  return GROUP_ORDER.map((kind) => {
    const ofKind = entries.filter((entry) => entry.kind === kind);
    return { kind, entries: ofKind.slice(0, limit), total: ofKind.length };
  }).filter((group) => group.total > 0);
}

/** The indexed Transactions of an Account, Payee, Category, group, Tag or Bank. */
export function transactionsOf(entry: SearchEntry, index: SearchEntry[]): SearchEntry[] {
  return index.filter((row) => {
    if (row.kind !== 'transaction') return false;
    switch (entry.kind) {
      case 'account':
        return row.accountId === entry.id;
      case 'payee':
        return row.payeeId === entry.id;
      case 'category':
        return row.categoryId === entry.id;
      case 'group':
        return row.groupId === entry.id;
      case 'bank':
        return row.bankId === entry.id;
      case 'tag':
        return row.tagIds?.includes(entry.id) ?? false;
      default:
        return false;
    }
  });
}

/** The Transactions list, searched for `query`: the way out to every Transaction. */
export const transactionsHref = (query: string): string =>
  `/transactions?text=${encodeURIComponent(query.trim())}`;

export interface Crumb {
  label: string;
  /** None on a group, which is not a page. */
  href?: string;
  /** What the crumb names, when it is an item the index holds. */
  entry?: SearchEntry;
}

export interface Trail {
  /** The navigation group ("Money"), which is not a page; none for History and Settings. */
  group?: string;
  page?: NavLink;
  /** From the page down to where the reader stands. */
  crumbs: Crumb[];
}

/** The item each list page names in its URL. */
const OPEN_PARAMS: Record<string, [param: string, kind: EntryKind][]> = {
  '/payees': [['payee', 'payee']],
  '/tags': [['tag', 'tag']],
  '/banks': [['bank', 'bank']],
  '/rules': [['rule', 'rule']],
  '/categories': [
    ['group', 'group'],
    ['category', 'category'],
  ],
};

/** What a path segment under a page is called when it names no indexed item. */
const SEGMENT_LABEL: Record<string, string> = {
  pension: 'Pension',
  drill: 'Drill-down',
  apply: 'Apply Rules',
  imports: 'Import',
  manual: 'Manual transaction',
  'real-estate': 'Real Estate',
  'life-policies': 'Life policy',
  assets: 'Pension asset',
};

/** Pages that live outside their section's path. */
const homePath = (pathname: string): string => {
  if (pathname.startsWith('/drill')) return '/analytics/drill';
  if (pathname.startsWith('/imports/')) return '/accounts/imports';
  return pathname;
};

export function trailOf(pathname: string, params: URLSearchParams, index: SearchEntry[]): Trail {
  const path = homePath(pathname);
  const page = NAV_LINKS.find((link) => isActive(path, link.href));
  if (!page) return { crumbs: [] };

  const nested = path
    .slice(page.href.length)
    .split('/')
    .filter(Boolean)
    .flatMap((segment): Crumb[] => {
      const known = SEGMENT_LABEL[segment];
      if (known) {
        return [{ label: known, href: segment === 'pension' ? '/accounts/pension' : undefined }];
      }
      const entry = index.find((candidate) => candidate.id === segment);
      return entry ? [{ label: entry.label, href: entry.href, entry }] : [];
    });
  const opened = (OPEN_PARAMS[page.href] ?? []).flatMap(([param, kind]): Crumb[] => {
    const entry = index.find((item) => item.kind === kind && item.id === params.get(param));
    return entry ? [{ label: entry.label, href: entry.href, entry }] : [];
  });
  return {
    group: NAV_GROUPS.find((group) => group.links.includes(page))?.label,
    page,
    crumbs: [{ label: page.label, href: page.href }, ...nested, ...opened],
  };
}
