import type { ChartSource } from './chart-data';
import { isRunningInterval } from './interval-label';

/** One period's total and where it drills down to. */
export interface PeriodValue {
  label: string;
  value: number;
  href: string;
  isPartial: boolean;
}

/** A trend bar: its period's total and link, its key, and whether it is still running. */
export interface TrendBarPeriod extends PeriodValue {
  /** The row's period key (`2026-03`, `2026-Q2`, `2026`, `2026-03-14`); null for no key. */
  key: string | null;
  /** Still running: its range reaches today. Partial but not running is cut short. */
  isRunning: boolean;
}

type Row = ChartSource['rows'][number];

/** Row `r`'s total and link. */
function periodValueOf(data: ChartSource, row: Row, r: number): PeriodValue {
  return {
    label: row.label,
    value: data.rowTotals[r] ?? 0,
    href: data.hrefs.rowTotals[r] ?? data.hrefs.total,
    isPartial: row.isPartial,
  };
}

/** Each row's total (a period, for a trend, bars or Net worth Widget), with its link. */
export function periodValues(data: ChartSource): PeriodValue[] {
  return data.rows.map((row, r) => periodValueOf(data, row, r));
}

/** Each row's total as a trend bar: its key, and whether it is still running or cut short. */
export function trendBarPeriods(data: ChartSource): TrendBarPeriod[] {
  return data.rows.map((row, r) => ({
    ...periodValueOf(data, row, r),
    key: row.key,
    isRunning: isRunningInterval(row),
  }));
}
