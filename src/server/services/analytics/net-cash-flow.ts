import type { CardFigure, NetCashFlowCard } from '@/lib/analytics/cards';
import type { ChartSource } from '@/lib/reporting/chart-data';
import { periodAverage } from '@/lib/reporting/period-average';
import { trendBarPeriods } from '@/lib/reporting/period-values';
import { periodWords } from '@/lib/reporting/period-words';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import { reportSource, statusOf } from './figures';
import type { AnalyticsReading } from './reading';

/**
 * Analytics' Net cash flow: every flow in or out of the household per interval of the Period,
 * signed CHF, as a bar each, with the best and weakest intervals and the complete ones' average.
 * Capital and Unclassified Transactions are included; Transfers are left out by the reporting
 * engine's base rows.
 */

export const NET_CASH_FLOW = 'Net cash flow';

/**
 * The best interval, then the weakest and the average of the complete ones; when every interval
 * is spending, the heaviest and the lightest instead (a month with no spending has no data yet,
 * so it isn't the lightest). Each figure opens its Drill-down.
 */
function bestAndWeakest(data: ChartSource): Pick<NetCashFlowCard, 'lead' | 'facts'> {
  const { noun, adjective } = periodWords(data);
  // The rows' own totals, as their Drill-downs add up.
  const totals = data.rows.map((_, r) => data.rowTotals[r] ?? 0);
  const isSpending = totals.every((value) => value <= 0);
  // Spending is negative: rank by magnitude so "heaviest" means the most spent.
  const ranked = isSpending ? totals.map(Math.abs) : totals;
  const top = ranked.indexOf(Math.max(...ranked));
  const candidates = isSpending ? ranked.filter((value) => value > 0) : ranked;
  const low = ranked.indexOf(Math.min(...(candidates.length > 0 ? candidates : ranked)));
  const [topLabel, lowLabel] = isSpending
    ? [`Heaviest ${noun}`, `Lightest ${noun}`]
    : [`Best net ${noun}`, `Weakest ${noun}`];
  const period = (index: number, label: string): CardFigure => ({
    label: `${label}: ${data.rows[index]!.label}`,
    value: totals[index]!,
    href: data.hrefs.rowTotals[index] ?? null,
  });
  const average = periodAverage(data, noun);
  return {
    lead: period(top, topLabel),
    facts: [period(low, lowLabel), { label: `${adjective} average`, ...average }],
  };
}

export async function netCashFlow(
  ctx: ServiceContext,
  reading: AnalyticsReading,
): Promise<NetCashFlowCard> {
  const report = await runReportQuery(ctx, {
    dateRange: reading.range,
    rows: reading.grain,
    columns: null,
    includeCapital: true,
  });
  const data = reportSource(report, reading);
  return {
    id: 'net-cash-flow',
    name: NET_CASH_FLOW,
    ...statusOf(report),
    periods: trendBarPeriods(data),
    ...bestAndWeakest(data),
  };
}
