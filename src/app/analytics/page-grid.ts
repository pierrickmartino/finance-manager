/**
 * Analytics' grid, shared by the page and its skeleton (./loading.tsx), so what shows while the
 * page opens stands exactly where the page will. A plain module, not a client one: a server
 * component reads these strings, never a client reference to them.
 */

/** The page: its header, then its parts. */
export const PAGE_CLASS = 'flex flex-col gap-6';

/** Under the header: the Key figures, then the body, generous between them. */
export const PARTS_CLASS = 'flex min-w-0 flex-col gap-10';

/**
 * The body under the Key figures, from `xl` up (narrower, the aside's names would be cut): three equal columns. Profit and loss, the spine,
 * takes the first two, the quiet spending insight under it; the aside the third: what stands
 * today whatever the Period, Recent transactions then Account balances. Under both, across the
 * whole page, the Cards read over the Period (ADR-0031). Below `xl`, one column in the DOM's
 * order: the statement and the insight, the aside (its two sections abreast from `md`), then the
 * Cards. Generous between those parts,
 * tighter within them.
 */
export const BODY_CLASS = 'grid min-w-0 grid-cols-1 gap-x-5 gap-y-10 xl:grid-cols-3';
export const SPINE_CLASS = 'flex min-w-0 flex-col gap-8 xl:col-span-2';
export const ASIDE_CLASS =
  'grid min-w-0 grid-cols-1 content-start gap-5 md:grid-cols-2 xl:col-start-3 xl:row-start-1 xl:grid-cols-1';
/** The Cards, under the spine and the aside, the page's full width. */
export const CARD_GROUPS_CLASS = 'flex min-w-0 flex-col gap-10 xl:col-span-3';
/**
 * Two Cards abreast from `xl` up, each as tall as the taller (Income by Category beside
 * Spending by Category, Income vs. expense beside Capital movements); one column below.
 */
export const CARD_PAIR_CLASS = 'grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-2';

/**
 * How tall each section's placeholder block stands, so the section it holds the place of arrives
 * at about its own height and nothing under it moves (measured loaded at 1440px and 390px wide:
 * the block is the section less its title and frame). A Card's block follows the Card's own width
 * as its content does (a ring by Category's list goes beside its ring, Profit per interval's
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
  /** Income by Category's and Spending by Category's: the rings and their list. */
  categoryRing: 'h-150 @lg:h-72',
  /**
   * As tall as Income vs. expense beside it, so nothing under the pair moves when no Capital was
   * booked, the usual case; a Card with several Categories grows past it.
   */
  capitalMovements: 'h-78',
  /** Five rows of cells, the key and the facts under them, stacked on a narrow Card. */
  profitPerInterval: 'h-102 @md:h-72',
  /** Its subtitle, its three figures in a row and its line, beside them on a wide Card. */
  eurFxRate: 'h-62 @3xl:h-44',
} as const;

/** The Cards' group heading (GLOSSARY: Analytics). */
export const BREAKDOWN_GROUP = 'Breakdown';
