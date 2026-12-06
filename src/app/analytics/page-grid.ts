/**
 * Analytics' grid, shared by the page and its skeleton (./loading.tsx), so what shows while the
 * page opens stands exactly where the page will. A plain module, not a client one: a server
 * component reads these strings, never a client reference to them.
 */

/** The page: its header, then its parts. */
export const PAGE_CLASS = 'flex flex-col gap-5';

/**
 * The header of a page read over a Period (./period-control): the title and the Period's dates on
 * the left, the Period control on the right; sticky, on the page's own fill.
 */
export const PERIOD_HEADER_CLASS =
  'sticky top-0 z-10 -mx-1 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 bg-paper px-1 py-2';

/** Under the header: the Key figures, then the body, generous between them. */
export const PARTS_CLASS = 'flex min-w-0 flex-col gap-10';

/**
 * The body under the Key figures, from `lg` up: three equal columns. Profit and loss, the spine,
 * takes the first two, the quiet spending insight under it; the aside (Recent transactions) the
 * third, down two rows; the Cards' two groups stand under the spine: Balances and categories
 * paired, each Card one column wide, then Per interval's two Cards each the spine's width. Below `lg`, one column in the DOM's order: the statement and the insight,
 * the aside, then the groups. Generous between those parts, tighter within them.
 */
export const BODY_CLASS = 'grid min-w-0 grid-cols-1 gap-x-5 gap-y-10 lg:grid-cols-3';
export const SPINE_CLASS = 'flex min-w-0 flex-col gap-8 lg:col-span-2';
export const ASIDE_CLASS =
  'flex min-w-0 flex-col gap-5 lg:col-start-3 lg:row-span-2 lg:row-start-1';
/** The Cards' two groups, under the spine, spaced as the page's parts are. */
export const CARD_GROUPS_CLASS = 'flex min-w-0 flex-col gap-10 lg:col-span-2';

/** The Cards' two groups' headings (GLOSSARY: Analytics). */
export const BALANCES_GROUP = 'Balances and categories';
export const PER_INTERVAL_GROUP = 'Per interval';
