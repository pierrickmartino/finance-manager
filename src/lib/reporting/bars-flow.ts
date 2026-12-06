import type { ChartSource } from './chart-data';
import { isRunningInterval } from './interval-label';
import type { FlowSlots } from './flow-source';
import { asExpense } from './line-flow';

/**
 * Each Interval's income and expense, read from a source whose two columns are its income and
 * its expense. Amounts are minor units.
 */

/**
 * One Interval's pair of bars: what came in and what went out, both positive while money came
 * in and went out, and signed when a side nets the wrong way (refunds outweighing spending).
 * Each link opens the Drill-down of its Interval and side, which sums to the bar.
 */
export interface IntervalPair {
  label: string;
  /**
   * The row's key: a month's, quarter's or year's (`2025-03`, `2025-Q1`, `2025`), or a day's
   * (`2025-03-14`) by day; null for a row with no key (the "none" bucket of its axis).
   */
  key: string | null;
  /** The Interval is cut short at the Period's start or still running ("to date"). */
  isPartial: boolean;
  /** The Interval is still running: its range reaches today, so its numbers will still change. */
  isRunning: boolean;
  income: number;
  expense: number;
  incomeHref: string;
  expenseHref: string;
}

/**
 * Each row's income and expense, read once.
 */
export function intervalPairsOf(
  data: ChartSource,
  { incomeSlot, expenseSlot }: FlowSlots,
): IntervalPair[] {
  return data.rows.map((row, r) => ({
    label: row.label,
    key: row.key,
    isPartial: row.isPartial,
    isRunning: isRunningInterval(row),
    income: data.cells[r]?.[incomeSlot] ?? 0,
    expense: asExpense(data.cells[r]?.[expenseSlot]),
    incomeHref: data.hrefs.cells[r]?.[incomeSlot] ?? data.hrefs.total,
    expenseHref: data.hrefs.cells[r]?.[expenseSlot] ?? data.hrefs.total,
  }));
}
