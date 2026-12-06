import type { ReportTable } from '../reporting';
import { isIncomplete, type AnalyticsReading } from './reading';

/**
 * The sparklines of Analytics' Key figures (spec #225, ticket #230): Net cash flow a point per
 * interval of the Period, read off its every flow per interval; Net worth the points of the Net
 * worth trend, each interval end of the Period then today. The Period's incomplete intervals are
 * partial (ADR-0016): drawn set apart, never read as a drop.
 */

/** One point of a sparkline: CHF minor units. */
export interface SparklinePoint {
  label: string;
  value: number;
  /** The current interval, to date. */
  isPartial: boolean;
}

/**
 * Net cash flow in each interval of the Period, from its every flow per interval (an interval a
 * row, its total the interval's net). An interval with nothing booked nets nothing.
 */
export function netCashFlowSparkline(
  flow: Pick<ReportTable, 'rows' | 'rowTotals'>,
  reading: AnalyticsReading,
): SparklinePoint[] {
  const net = new Map(flow.rows.map((row, r) => [row.key, flow.rowTotals[r] ?? 0]));
  return reading.intervals.map((interval) => ({
    label: interval.label,
    value: net.get(interval.key) ?? 0,
    isPartial: isIncomplete(interval),
  }));
}

/** Net worth's points: the Net worth trend's, the Period's start, each interval end, then today. */
export function netWorthSparkline(trend: ReportTable): SparklinePoint[] {
  return trend.rows.map((row, r) => ({
    label: row.label,
    value: trend.rowTotals[r] ?? 0,
    isPartial: row.isPartial,
  }));
}
