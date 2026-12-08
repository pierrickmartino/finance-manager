import { accountsHref } from '@/lib/accounts/links';
import type { ServiceContext } from '../context';
import { addDays } from '../fx/dates';
import { runNetWorthPoints, type ReportTable } from '../reporting';
import { balanceChange, type Comparison } from './key-figure-change';
import type { ProfitAndLossRow } from './profit-and-loss';
import { isIncomplete, type AnalyticsReading } from './reading';

/**
 * The Profit and loss's bridge from Net cash flow to Net worth (spec #421): the rows after Net
 * cash flow, read from balances rather than flows. Each opens the Accounts rather than a
 * Drill-down, has no Category group, counts the Accounts left out for want of an FX rate, and is
 * compared whenever the Account data reaches back to the Comparison period's start
 * (`balanceChange`).
 *
 * The change in Net worth is Net worth at the end of the Period less Net worth at its start: the
 * computed balances Net worth reads (ADR-0014), each date's at that date's FX rate (ADR-0002).
 */

/** What the bridge reads besides its Period: the Comparison period, and Net worth over the Period. */
export interface BridgeLoads {
  comparison: Promise<Comparison>;
  /** Net worth at the Period's start, then at each interval's end (`netWorthTrend`). */
  trend: Promise<ReportTable>;
}

/** Net worth at the Comparison period's start (the end of the day before) and at its end. */
function comparisonTrend(
  ctx: ServiceContext,
  { reading, period }: Comparison,
): Promise<ReportTable> {
  const start = addDays(period.from, -1);
  return runNetWorthPoints(ctx, reading.grain, [
    { key: start, label: start, date: start, isPartial: false },
    { key: period.to, label: period.to, date: period.to, isPartial: false },
  ]);
}

/** Net worth's change from a trend's first point to its last; nothing with no Account. */
const changeOver = ({ rowTotals }: ReportTable): number =>
  (rowTotals.at(-1) ?? 0) - (rowTotals[0] ?? 0);

/**
 * The change in Net worth over the reading, against the Comparison period, good when up; a point
 * per interval, each that interval's own change, so the points add up to the row.
 */
async function netWorthChangeRow(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  { comparison: comparisonLoad, trend: trendLoad }: BridgeLoads,
): Promise<ProfitAndLossRow> {
  const [comparison, trend] = await Promise.all([comparisonLoad, trendLoad]);
  const earlierTrend = await comparisonTrend(ctx, comparison);
  const [value, earlier] = [changeOver(trend), changeOver(earlierTrend)];
  const change = balanceChange(comparison, [value, earlier], {
    goodDirection: 'up',
    href: accountsHref({ date: comparison.period.to }),
  });
  const totals = trend.rowTotals;
  return {
    id: 'netWorthChange',
    kind: 'balance',
    label: 'Change in Net worth',
    value,
    href: accountsHref({ date: reading.to }),
    unconverted: trend.unconvertedCount,
    earlier: change === null ? null : earlier,
    change,
    // The trend's first point is the Period's start; each next one an interval's end.
    sparkline: reading.intervals.map((interval, index) => ({
      label: interval.label,
      value: (totals[index + 1] ?? 0) - (totals[index] ?? 0),
      isPartial: isIncomplete(interval),
    })),
  };
}

/** The bridge's rows, in order, after Net cash flow. */
export async function bridgeRows(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  loads: BridgeLoads,
): Promise<ProfitAndLossRow[]> {
  return [await netWorthChangeRow(ctx, reading, loads)];
}
