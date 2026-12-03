import type { BankStripMark } from '@/lib/reporting/bank-strip';
import type { IntervalPair } from '@/lib/reporting/bars-flow';
import type { Heatmap } from '@/lib/reporting/heatmap';
import type { FlowPoint } from '@/lib/reporting/line-flow';
import type { TrendBarPeriod } from '@/lib/reporting/period-values';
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

/**
 * Income and expense per interval (ADR-0022): an Income and an Expense bar for every Interval of
 * its Period on a value axis, the average Profit of the complete ones a line across them.
 */
export interface IncomeAndExpensePerIntervalCard extends CardBase {
  id: 'income-and-expense-per-interval';
  intervals: IntervalPair[];
  /** The complete Intervals' average Profit; null with no complete Interval. */
  averageProfit: number | null;
}

/** A total that opens its Drill-down. */
export interface LinkedTotal {
  /** CHF minor units; null where no Transaction falls. */
  value: number | null;
  href: string;
}

/**
 * Spending by Category: a ring of the Expense Categories over the whole Period, the seven largest
 * named and the rest folded into "Other", the total in its hole.
 */
export interface SpendingByCategoryCard extends CardBase {
  id: 'spending-by-category';
  slices: RingSlice[];
  total: LinkedTotal;
}

/** A figure a Card states in words: what it is, its amount, and its Drill-down. */
export interface CardFigure {
  label: string;
  /** CHF minor units; null where there is none (no complete Interval to average). */
  value: number | null;
  href: string | null;
}

/**
 * Net cash flow: a bar per Interval of its Period, headed by its best Interval (its heaviest,
 * when every one is spending), then its weakest (lightest) and the complete ones' average.
 */
export interface NetCashFlowCard extends CardBase {
  id: 'net-cash-flow';
  periods: TrendBarPeriod[];
  lead: CardFigure;
  facts: CardFigure[];
}

/**
 * Profit per interval: Income, Expense and Capital per Interval of its Period, then Profit,
 * Unclassified (when there is any) and Net cash flow, each with its Total, as a heatmap.
 */
export interface ProfitPerIntervalCard extends CardBase {
  id: 'profit-per-interval';
  heatmap: Heatmap;
}

/**
 * Account balances today by Bank: every Bank in one stacked bar, each with its balance, logo and
 * Account count, then the total. It doesn't depend on the Period, and has no Card Period.
 */
export interface AccountBalancesCard extends CardBase {
  id: 'account-balances';
  strip: BankStripMark;
}

export type AnalyticsCard =
  | IncomeVsExpenseCard
  | IncomeAndExpensePerIntervalCard
  | SpendingByCategoryCard
  | NetCashFlowCard
  | ProfitPerIntervalCard
  | AccountBalancesCard;

export type CardId = AnalyticsCard['id'];
