import { periodGrain } from '@/lib/analytics/period';
import {
  regrained,
  totalInterval,
  type PeriodReading,
  type TotalInterval,
} from '../analytics/interval-totals';
import type { ServiceContext } from '../context';
import { runReportQuery, type ReportQuery, type ReportQueryInput } from '../reporting';
import { ends } from '../reporting/cell-ref';
import { periodKey, periodSpan } from '../reporting/periods';

/** A Tag's net by Interval over its own stretch of the Period, for the Tags page's chart. */
export interface TagTrend {
  /** The Tag total's query by Interval, a row each: an Interval's Drill-down is its row. */
  query: ReportQuery;
  /**
   * From the Interval of the first counted amount to that of the last, oldest first, the empty
   * ones between at 0; none when nothing is counted.
   */
  intervals: TotalInterval[];
}

/**
 * The trend of what `query` (a Tag's total over `period`) counts. The Period's length rule,
 * applied to the stretch from the first counted amount to the last, chooses its Intervals. It
 * reads calendar months alone, so one query by month gives both the stretch and every bar.
 */
export async function readTagTrend(
  ctx: ServiceContext,
  period: PeriodReading,
  query: ReportQueryInput,
): Promise<TagTrend> {
  const report = await runReportQuery(ctx, { ...query, rows: 'month' });
  const months = report.rows.map((row, i) => ({
    ...periodSpan(row.key!, 'month'),
    netMinor: report.rowTotals[i] ?? null,
  }));
  // A month whose amounts net to zero is booked; one with none has no net.
  const booked = ends(months.filter(({ netMinor }) => netMinor !== null));
  if (!booked) return { query: report.query, intervals: [] };

  const [first, last] = booked;
  const grain = periodGrain(first.from, last.to);
  const [firstKey, lastKey] = [periodKey(first.from, grain), periodKey(last.from, grain)];
  const regrainedPeriod = regrained(period, grain);
  const netOf = (key: string): number =>
    months
      .filter(({ from }) => periodKey(from, grain) === key)
      .reduce((sum, { netMinor }) => sum + (netMinor ?? 0), 0);
  return {
    query: { ...report.query, rows: grain },
    intervals: regrainedPeriod.reading.intervals
      .filter(({ key }) => key >= firstKey && key <= lastKey)
      .map((interval) => totalInterval(regrainedPeriod, interval, netOf(interval.key))),
  };
}
