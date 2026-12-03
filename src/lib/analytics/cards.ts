import type { FlowPoint } from '@/lib/reporting/line-flow';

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

export type AnalyticsCard = IncomeVsExpenseCard;

export type CardId = AnalyticsCard['id'];
