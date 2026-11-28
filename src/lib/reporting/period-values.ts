import type { ChartSource } from './chart-data';
import type { TrendBar } from './trend-bar-plate';

/** One period's total and where it drills down to. */
export interface PeriodValue {
  label: string;
  value: number;
  href: string;
  isPartial: boolean;
}

/** Each row's total (a period, for a trend, bars or Net worth Widget), with its link. */
export function periodValues(data: ChartSource): PeriodValue[] {
  return data.rows.map((row, r) => ({
    label: row.label,
    value: data.rowTotals[r] ?? 0,
    href: data.hrefs.rowTotals[r] ?? data.hrefs.total,
    isPartial: row.isPartial,
  }));
}

/** A trend bar: its period's total and link, and what its plate says the Interval is. */
export type TrendBarPeriod = PeriodValue & TrendBar;

/** Each row's total as a trend bar: its key, and whether it is still running or cut short. */
export function trendBarPeriods(data: ChartSource): TrendBarPeriod[] {
  return periodValues(data).map((period, r) => {
    const row = data.rows[r];
    return {
      ...period,
      key: row?.key ?? null,
      isRunning: period.isPartial && !row?.isCutShort,
    };
  });
}
