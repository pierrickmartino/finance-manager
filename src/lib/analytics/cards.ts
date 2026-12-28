import type { BankStripMark, RealEstateStripMark } from '@/lib/reporting/bank-strip';
import type { Heatmap } from '@/lib/reporting/heatmap';
import type { IntervalFact } from '@/lib/reporting/interval-facts';
import type { FlowPoint } from '@/lib/reporting/line-flow';
import type { RingSlice } from '@/lib/reporting/ring';

/**
 * Analytics' Cards (GLOSSARY: Card): one variant per Card, keyed by its id, each carrying exactly
 * what its mark draws, read on the server with every figure linked to its Drill-down. Amounts are
 * CHF minor units, formatted where they are drawn.
 */

/** What every Card says besides its mark. */
export interface CardBase {
  name: string;
  /** Nothing the Card reports falls in its Period. */
  isEmpty: boolean;
  /** Transactions (Accounts, for balances) left out of its figures for want of an FX rate. */
  unconvertedCount: number;
}

/**
 * Income vs. expense (ADR-0020): two overlapping areas by day, each point the running total from
 * the Period's first day, so the last gap is its Profit.
 */
export interface IncomeVsExpenseCard extends CardBase {
  id: 'income-vs-expense';
  points: FlowPoint[];
}

/** A total that opens its Drill-down. */
export interface LinkedTotal {
  /** CHF minor units; null where no Transaction falls. */
  value: number | null;
  href: string;
}

/**
 * Spending by Category: a ring of the Expense Categories over the whole Period, the seven largest
 * named and the rest folded into "Other", then the Unclassified money out, the total in its hole.
 */
export interface SpendingByCategoryCard extends CardBase {
  id: 'spending-by-category';
  slices: RingSlice[];
  total: LinkedTotal;
  /** Unclassified money in over the Period, CHF minor units: said beside the ring, never in it. */
  unclassifiedIn: number;
}

/**
 * Income by Category: Spending by Category's twin, a ring of the Income Categories, then the
 * Unclassified money in, the total in its hole.
 */
export interface IncomeByCategoryCard extends CardBase {
  id: 'income-by-category';
  slices: RingSlice[];
  total: LinkedTotal;
  /** Unclassified money out over the Period, CHF minor units, negative: said beside the ring. */
  unclassifiedOut: number;
}

/**
 * Profit per interval: Income, Expense and Capital per Interval of its Period, then Profit,
 * Unclassified (when there is any) and Net cash flow, each with its Total, as a heatmap. Under it,
 * its Profit read across the complete Intervals: the best, the weakest and their average (ADR-0030).
 */
export interface ProfitPerIntervalCard extends CardBase {
  id: 'profit-per-interval';
  heatmap: Heatmap;
  facts: IntervalFact[];
}

/**
 * Account balances today by Bank: every Bank in one stacked bar, each with its balance, logo and
 * Account count, then the total; each Real Estate's value beside them (ADR-0045). It doesn't
 * depend on the Period, and has no Card Period.
 */
export interface AccountBalancesCard extends CardBase {
  id: 'account-balances';
  /**
   * Liquid assets (GLOSSARY): every shown Account but the 3a and loan ones, by Bank, and each Life
   * policy not tied to 3a, its total the subtotal.
   */
  liquidAssets: BankStripMark;
  /**
   * Locked (GLOSSARY): the shown 3a Accounts, by Bank, and each Life policy tied to 3a, its total
   * the subtotal; no items when none.
   */
  locked: BankStripMark;
  /** Debt (GLOSSARY): the shown loan Accounts, by Bank, its total the subtotal; no items when none. */
  debt: BankStripMark;
  /** Each Real Estate worth more than zero today, its total the subtotal; no items when none. */
  realEstate: RealEstateStripMark;
  /** Net worth today: Liquid assets, Locked, Real Estate and Debt, the Card's foot. */
  net: AccountBalancesNet;
  /** What the Pension assets add beside Net worth; null when none is worth more than zero today. */
  pension: AccountBalancesPension | null;
}

/** The Card's figure beside Net worth (GLOSSARY: Net worth including pension, ADR-0048). */
export interface AccountBalancesPension {
  /** Every Pension asset's value today, in CHF minor units. */
  assetsMinor: number;
  netWorthIncludingPensionMinor: number;
  /** The Pension page. */
  href: string;
}

/** The Account balances Card's foot: Net worth today, every section together. */
export interface AccountBalancesNet {
  /** CHF minor units; null when no balance could be converted. */
  total: number | null;
  href: string;
  /** The Accounts counted on every side. */
  accountCount: number;
  /** The Real Estate counted. */
  realEstateCount: number;
  /** The Life policies counted, on either side. */
  lifePolicyCount: number;
}

/** What the EUR FX rate is quoted in: under its Card's title, in its line's words and its prompt. */
export const EUR_FX_RATE_SUBTITLE = 'CHF per 1 EUR';

/** An FX rate on a day: CHF per 1 EUR as exact decimal text ("0.9412"). */
export interface RatePoint {
  date: string;
  rate: string;
}

/**
 * The EUR FX rate (GLOSSARY: EUR FX rate Card): CHF per 1 EUR, a point per ECB publication day in
 * its Period on a date axis, the rate in effect on its first day, the newest on or before today
 * and the change between them. No figure opens a Drill-down: no Transaction stands behind a rate.
 */
export interface EurFxRateCard extends CardBase {
  id: 'eur-fx-rate';
  /** The days its date axis spans: the Period's first day to today. */
  from: string;
  to: string;
  /** Each publication day in the Period with its rate, oldest first. */
  points: RatePoint[];
  /**
   * The rate in effect on the Period's first day (that day's or the most recent earlier), else
   * the first rate in the Period; null with none in effect anywhere in it.
   */
  start: RatePoint | null;
  /** The newest rate on or before today; null with none. */
  end: RatePoint | null;
  /** end ÷ start − 1 (−0.01 for −1%); null when either is missing. */
  change: number | null;
  /** Why the FX rates are Stale, as the FX rate status gives it; null when they are not. */
  staleReason: string | null;
}

/** The two ways Capital moves: money out leads (GLOSSARY: Capital movements). */
export type CapitalDirection = 'out' | 'in';

/** One Interval of the Card's Period, as its chart and the prompt name it. */
export interface CapitalInterval {
  key: string;
  label: string;
  isPartial: boolean;
  /** Partial for starting after its first day; a partial one that isn't is still running. */
  isCutShort?: boolean;
}

/** An amount in one direction, positive whichever it is, opening the Transactions behind it. */
export interface CapitalFigure {
  /** CHF minor units; 0 where nothing was booked. */
  value: number;
  href: string;
}

/** What a Category moved in one direction: its total, its share of that direction, by Interval. */
export interface CapitalFlow {
  total: number;
  /** 0–1. */
  share: number;
  href: string;
  /** One per Interval of the Card, in their order. */
  cells: CapitalFigure[];
}

/** A Capital Category, or "Other"; null in a direction it never moved in. */
export interface CapitalSeries {
  key: string;
  label: string;
  /** Its step of the ramp, 0 (`ramp-1`) for the largest, the same both ways; null for "Other". */
  slot: number | null;
  out: CapitalFlow | null;
  in: CapitalFlow | null;
  /** On "Other" alone: the Categories it folds, largest movement first. */
  folded?: CapitalSeries[];
}

/**
 * Capital movements: the Capital of its Period as bars per Interval stacked by Category, money out
 * above the zero line and money in below, then each direction's Categories and total, and the net.
 * Each amount goes by its own sign, so a sale and a purchase in one Category never net.
 */
export interface CapitalMovementsCard extends CardBase {
  id: 'capital-movements';
  intervals: CapitalInterval[];
  /** Largest movement (out plus in) first, the five largest named, then "Other". */
  series: CapitalSeries[];
  /** Each direction's total, positive; null when nothing moved that way. */
  out: LinkedTotal;
  in: LinkedTotal;
  /** Money in less money out, signed: the Profit and loss's Capital over the same Period. */
  net: LinkedTotal;
}

export type AnalyticsCard =
  | IncomeVsExpenseCard
  | CapitalMovementsCard
  | IncomeByCategoryCard
  | SpendingByCategoryCard
  | ProfitPerIntervalCard
  | AccountBalancesCard
  | EurFxRateCard;

export type CardId = AnalyticsCard['id'];
