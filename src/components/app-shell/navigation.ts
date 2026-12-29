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

/** The Pages menu's pages, in their groups. History and Settings are icons in the bar instead. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    links: [
      { href: '/analytics', label: 'Analytics', icon: 'analytics' },
      { href: '/financial-health', label: 'Financial health', icon: 'health' },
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
      { href: '/mortgages', label: 'Mortgages', icon: 'mortgages' },
      { href: '/tax', label: 'Tax file', icon: 'tax' },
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
];

/** The pages the app bar gives as icons, beside the notifications bell. */
export const FOOTER_LINKS: NavLink[] = [
  { href: '/history', label: 'History', icon: 'history' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
];

/** Every page the app's navigation names. */
export const NAV_LINKS: readonly NavLink[] = [
  ...NAV_GROUPS.flatMap((group) => group.links),
  ...FOOTER_LINKS,
];

const ALL_HREFS = NAV_LINKS.map((link) => link.href);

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
