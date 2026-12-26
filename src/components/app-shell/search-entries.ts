import { ADD_KINDS, addHref, type AddKind } from '@/lib/add-param';
import { itemHref, type SearchItem, type SearchItemKind } from '@/lib/search/items';
import type { IconName } from './icon';
import { FOOTER_LINKS, NAV_GROUPS } from './navigation';

/** What the search offers from the names the browser holds: a page, an item or an action. */
export interface SearchEntry {
  /** Unique among the entries. */
  key: string;
  kind: 'page' | 'action' | SearchItemKind;
  name: string;
  detail: string | null;
  href: string;
  icon: IconName;
  /** Only an item's. */
  item?: SearchItem;
}

interface KindLook {
  /** Heads its results. */
  plural: string;
  /** Said of one with no detail of its own. */
  singular: string;
  icon: IconName;
}

/** The kinds in the order their results stand in. */
const ITEM_KINDS: Record<SearchItemKind, KindLook> = {
  account: { plural: 'Accounts', singular: 'Account', icon: 'accounts' },
  payee: { plural: 'Payees', singular: 'Payee', icon: 'payees' },
  category: { plural: 'Categories', singular: 'Category', icon: 'categories' },
  group: { plural: 'Category groups', singular: 'Category group', icon: 'categories' },
  tag: { plural: 'Tags', singular: 'Tag', icon: 'tags' },
  bank: { plural: 'Banks', singular: 'Bank', icon: 'banks' },
  mortgage: { plural: 'Mortgages', singular: 'Mortgage', icon: 'mortgages' },
  'real-estate': { plural: 'Real Estate', singular: 'Real Estate', icon: 'mortgages' },
  'pension-asset': { plural: 'Pension assets', singular: 'Pension asset', icon: 'shield' },
  'life-policy': { plural: 'Life policies', singular: 'Life policy', icon: 'shield' },
  rule: { plural: 'Rules', singular: 'Rule', icon: 'rules' },
};

export const kindPlural = (kind: SearchItemKind): string => ITEM_KINDS[kind].plural;

export const PAGE_ENTRIES: SearchEntry[] = [
  ...NAV_GROUPS.flatMap(({ label, links }) => links.map((link) => ({ ...link, group: label }))),
  ...FOOTER_LINKS.map((link) => ({ ...link, group: null })),
].map(({ href, label, icon, group }) => ({
  key: `page:${href}`,
  kind: 'page',
  name: label,
  detail: group,
  href,
  icon,
}));

/** The Add drawers that need no open item, by the page each is on. */
const ADD_PAGES: Partial<Record<AddKind, [path: string, item: string]>> = {
  account: ['/accounts', 'Account'],
  bank: ['/banks', 'Bank'],
  payee: ['/payees', 'Payee'],
  category: ['/categories', 'Category'],
  'category-group': ['/categories', 'Category group'],
  tag: ['/tags', 'Tag'],
  rule: ['/rules', 'Rule'],
  mortgage: ['/mortgages', 'Mortgage'],
  'real-estate': ['/mortgages', 'Real Estate'],
  'tax-group': ['/tax', 'Tax group'],
};

export const ACTION_ENTRIES: SearchEntry[] = ADD_KINDS.flatMap((kind) => {
  const page = ADD_PAGES[kind];
  if (!page) return [];
  const [path, item] = page;
  return {
    key: `action:${kind}`,
    kind: 'action' as const,
    name: `Add ${item}`,
    detail: null,
    href: addHref(path, '', kind),
    icon: 'plus' as const,
  };
});

export function itemEntry(item: SearchItem): SearchEntry {
  const { singular, icon } = ITEM_KINDS[item.kind];
  const detail = item.detail ?? singular;
  return {
    key: `${item.kind}:${item.id}`,
    kind: item.kind,
    name: item.name,
    detail: item.isArchived ? `${detail} · Archived` : detail,
    href: itemHref(item),
    icon,
    item,
  };
}

export interface EntryGroup {
  heading: string;
  entries: SearchEntry[];
  /** How many there are, the ones left out of `entries` included. */
  total: number;
}

const HEADINGS: [SearchEntry['kind'], string][] = [
  ['page', 'Pages'],
  ...Object.entries(ITEM_KINDS).map(([kind, { plural }]): [SearchItemKind, string] => [
    kind as SearchItemKind,
    plural,
  ]),
  ['action', 'Actions'],
];

/** The entries under their kind's heading, at most `limit` of each; empty kinds left out. */
export function groupEntries(entries: readonly SearchEntry[], limit: number): EntryGroup[] {
  return HEADINGS.map(([kind, heading]) => {
    const ofKind = entries.filter((entry) => entry.kind === kind);
    return { heading, entries: ofKind.slice(0, limit), total: ofKind.length };
  }).filter((group) => group.total > 0);
}
