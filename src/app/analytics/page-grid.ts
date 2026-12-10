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
 * takes the first two, the quiet spending insight under it; the aside the third: what stands
 * today whatever the Period, Recent transactions then Account balances. Under both, across the
 * whole page, the Cards read over the Period (ADR-0031). Below `lg`, one column in the DOM's
 * order: the statement and the insight, the aside, then the Cards. Generous between those parts,
 * tighter within them.
 */
export const BODY_CLASS = 'grid min-w-0 grid-cols-1 gap-x-5 gap-y-10 lg:grid-cols-3';
export const SPINE_CLASS = 'flex min-w-0 flex-col gap-8 lg:col-span-2';
export const ASIDE_CLASS = 'flex min-w-0 flex-col gap-5 lg:col-start-3 lg:row-start-1';
/** The Cards, under the spine and the aside, the page's full width. */
export const CARD_GROUPS_CLASS = 'flex min-w-0 flex-col gap-10 lg:col-span-3';
/**
 * Two Cards abreast from `md` up, each as tall as the taller (Spending by Category, Income vs.
 * expense); one column below.
 */
export const CARD_PAIR_CLASS = 'grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2';
/**
 * A Card standing alone in a pair's left half from `md` up, the half beside it left empty (the
 * EUR FX rate); the full width below.
 */
export const CARD_HALF_CLASS = CARD_PAIR_CLASS;

/**
 * How tall each section's placeholder block stands, so the section it holds the place of arrives
 * at about its own height and nothing under it moves (measured loaded at 1440px and 390px wide:
 * the block is the section less its title and frame). A Card's block follows the Card's own width
 * as its content does (Spending by Category's list goes beside its ring, Profit per interval's
 * facts into one row, from `@md`); the other sections', the window's.
 */
export const PLACEHOLDER_BLOCK_CLASS = {
  /** Its headline, the comparison header and six ruled rows, then its note (wrapping on a phone). */
  profitAndLoss: 'h-132 sm:h-120',
  /** Its headline, a sentence and twelve bars (the sentence wrapping on a phone). */
  spendingInsights: 'h-70 sm:h-64',
  /** Six rows and View all. */
  recentTransactions: 'h-78',
  /** The Banks' strip, two Banks and the total. */
  accountBalances: 'h-36',
  spendingByCategory: 'h-135 @md:h-66',
  /** Five rows of cells, the key and the facts under them, stacked on a narrow Card. */
  profitPerInterval: 'h-102 @md:h-72',
  /** Its subtitle, its three figures in a row and its line with its dates under it. */
  eurFxRate: 'h-62',
} as const;

/** The Cards' group heading (GLOSSARY: Analytics). */
export const PERIOD_GROUP = 'Over the Period';
