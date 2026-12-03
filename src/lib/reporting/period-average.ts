import type { TimeAxis } from '@/server/services/reporting/query';
import { divideRounded } from './average';
import { periodSumDrill, type ChartSource } from './chart-data';
import { averaged, drillUrl } from './drill-link';

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

/**
 * The average of the complete periods' totals, rounded as the engine rounds, and its
 * Drill-down: the complete periods as an average per row period. A period still running or cut
 * short is left out, as it would drag the average down; with no complete period there is no
 * average (null), never one of nothing. The link is there only where the Drill-down works out
 * that same number: a sum whose rows are those periods.
 */
export function periodAverage(
  data: ChartSource,
  period: TimeAxis,
): { value: number | null; href: string | null } {
  const partial = data.rows.filter((row) => row.isPartial).map((row) => row.key);
  if (partial.length === data.rows.length) return { value: null, href: null };
  const counted = data.rows.flatMap((row, r) => (row.isPartial ? [] : [data.rowTotals[r] ?? 0]));
  const value = divideRounded(sum(counted), counted.length);
  const byPeriod = periodSumDrill(data);
  const isAverageOfRange = byPeriod?.period === period;
  const cell = partial.length > 0 ? { row: { except: partial } } : {};
  return {
    value,
    href: byPeriod && isAverageOfRange ? drillUrl(averaged(byPeriod.drill, period), cell) : null,
  };
}
