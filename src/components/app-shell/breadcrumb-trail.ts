import { backLink, originFromParams } from '@/lib/reporting/drill-origin';
import { itemHref, type SearchItem, type SearchItemKind } from '@/lib/search/items';
import { FOOTER_LINKS, NAV_GROUPS, isActive, type NavLink } from './navigation';

/** One step of the trail under its page: an item, or a place with no name of its own (Import). */
export interface Crumb {
  label: string;
  /** Where it leads; null for a place that can't be opened by itself. */
  href: string | null;
  /** The item it names, whose siblings its menu offers; null for a place. */
  item: SearchItem | null;
}

/** Where the reader stands: the page in its navigation group, then what is open under it. */
export interface Trail {
  /** "Money"; null on History and Settings, which belong to no group. */
  group: string | null;
  page: NavLink;
  /** Whether the URL names something under the page, known before `crumbs` can name it. */
  hasOpen: boolean;
  crumbs: Crumb[];
}

const PAGES: NavLink[] = [...NAV_GROUPS.flatMap((group) => group.links), ...FOOTER_LINKS];

/** The items a list page opens in place, by the parameter naming each. */
const OPEN_ITEMS: Record<string, readonly [param: string, kind: SearchItemKind][]> = {
  '/payees': [['payee', 'payee']],
  '/tags': [['tag', 'tag']],
  '/banks': [['bank', 'bank']],
  '/rules': [['rule', 'rule']],
  '/categories': [
    ['group', 'group'],
    ['category', 'category'],
  ],
};

/** The path segments that are a place rather than an item's id. */
const PLACES: Record<string, string> = {
  pension: 'Pension',
  drill: 'Drill-down',
  apply: 'Apply all Rules',
  imports: 'Import',
  manual: 'Manual transaction',
};
/** The only place with a page of its own to go back up to. */
const PENSION_SEGMENT = 'pension';
/** Applies every Rule, or the one its URL names (`?ruleId=`). */
const APPLY_SEGMENT = 'apply';
/** Under an Account, these are listed on its Manage tab, so its crumb goes back there. */
const MANAGE_SEGMENTS: readonly string[] = ['imports', 'manual'];

/** The page a pathname belongs to, and its segments below it. */
function splitPath(pathname: string, params: URLSearchParams): [NavLink, string[]] | null {
  const under = (path: string, segments: string[]): [NavLink, string[]] | null => {
    const page = PAGES.find((link) => isActive(path, link.href));
    return page ? [page, segments] : null;
  };
  // A Drill-down belongs to the page it was opened from, an Import preview to the Accounts.
  if (pathname === '/drill') {
    const { href } = backLink(originFromParams(Object.fromEntries(params)));
    return under(href.split('?')[0]!, ['drill']);
  }
  if (pathname.startsWith('/imports/')) return under('/accounts', ['imports']);
  const found = under(pathname, []);
  if (!found) return null;
  const [page] = found;
  return [page, pathname.slice(page.href.length).split('/').filter(Boolean)];
}

/**
 * The trail of a URL, or null on a page outside the navigation. An item is named from `items`:
 * one not there (still loading, or gone) is left out rather than shown as an id.
 */
export function trailOf(
  pathname: string,
  params: URLSearchParams,
  items: readonly SearchItem[],
): Trail | null {
  const split = splitPath(pathname, params);
  if (!split) return null;
  const [page, segments] = split;
  const isManaged = segments.some((segment) => MANAGE_SEGMENTS.includes(segment));

  const itemCrumb = (item: SearchItem | undefined): Crumb[] => {
    if (!item) return [];
    const suffix = item.kind === 'account' && isManaged ? '?tab=manage' : '';
    return [{ label: item.name, href: itemHref(item) + suffix, item }];
  };
  const nested = segments.flatMap((segment): Crumb[] => {
    const label = PLACES[segment];
    if (!label) return itemCrumb(items.find((item) => item.id === segment));
    if (segment === APPLY_SEGMENT && params.get('ruleId')) {
      return [{ label: 'Apply Rule', href: null, item: null }];
    }
    const href = segment === PENSION_SEGMENT ? `${page.href}/${segment}` : null;
    return [{ label, href, item: null }];
  });
  const openParams = OPEN_ITEMS[pathname] ?? [];
  const opened = openParams.flatMap(([param, kind]) =>
    itemCrumb(items.find((item) => item.kind === kind && item.id === params.get(param))),
  );
  return {
    group: NAV_GROUPS.find((group) => group.links.includes(page))?.label ?? null,
    page,
    hasOpen: segments.length > 0 || openParams.some(([param]) => params.has(param)),
    crumbs: [...nested, ...opened],
  };
}

/** The items that could stand where `item` does: its kind's, a Category's within its group. */
export function siblingsOf(item: SearchItem, items: readonly SearchItem[]): SearchItem[] {
  return items.filter(
    (other) =>
      other.kind === item.kind && (item.kind !== 'category' || other.parentId === item.parentId),
  );
}
