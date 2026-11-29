import type { IconName } from './icon';

export interface NavLink {
  href: string;
  label: string;
  icon: IconName;
}

export interface NavGroup {
  label: string;
  links: NavLink[];
}

/** Every signed-in destination, grouped as the sidebar shows them. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    links: [
      { href: '/analytics', label: 'Analytics', icon: 'analytics' },
      { href: '/analytics/categories', label: 'Categories per interval', icon: 'heatmap' },
    ],
  },
  {
    label: 'Money',
    links: [
      { href: '/transactions', label: 'Transactions', icon: 'transactions' },
      { href: '/recurring-payments', label: 'Recurring payments', icon: 'recurring' },
      { href: '/unclassified', label: 'Unclassified', icon: 'inbox' },
      { href: '/accounts', label: 'Accounts', icon: 'accounts' },
    ],
  },
  {
    label: 'Organize',
    links: [
      { href: '/categories', label: 'Categories', icon: 'categories' },
      { href: '/payees', label: 'Payees', icon: 'payees' },
      { href: '/tags', label: 'Tags', icon: 'tags' },
      { href: '/rules', label: 'Rules', icon: 'rules' },
      { href: '/banks', label: 'Banks', icon: 'banks' },
    ],
  },
  {
    label: 'System',
    links: [
      { href: '/history', label: 'History', icon: 'history' },
      { href: '/settings', label: 'Settings', icon: 'settings' },
    ],
  },
];

const ALL_LINKS = NAV_GROUPS.flatMap((group) => group.links);
const ALL_HREFS = ALL_LINKS.map((link) => link.href);

/** True when `pathname` is `href`'s page or a page nested under it. */
const isUnder = (pathname: string, href: string): boolean =>
  pathname === href || pathname.startsWith(`${href}/`);

/**
 * True when `pathname` is the link's page or a page nested under it, unless another link is
 * nested under this one and matches too: Categories per interval, not Analytics, is active on
 * `/analytics/categories`.
 */
export function isActive(pathname: string, href: string): boolean {
  if (!isUnder(pathname, href)) return false;
  return !ALL_HREFS.some(
    (other) => other !== href && isUnder(other, href) && isUnder(pathname, other),
  );
}

/** The top bar's pills: the pages used most. Every other page sits in the More menu. */
const PRIMARY_HREFS = ['/analytics', '/transactions', '/accounts', '/categories'];

export const PRIMARY_LINKS: NavLink[] = PRIMARY_HREFS.flatMap((href) =>
  ALL_LINKS.filter((link) => link.href === href),
);

/** The More menu: every page that isn't a pill, still in its group. */
export function overflowGroups(): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    label: group.label,
    links: group.links.filter((link) => !PRIMARY_HREFS.includes(link.href)),
  })).filter((group) => group.links.length > 0);
}
