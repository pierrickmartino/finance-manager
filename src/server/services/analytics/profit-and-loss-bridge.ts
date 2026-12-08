import { accountsHref } from '@/lib/accounts/links';
import type { ServiceContext } from '../context';
import { addDays } from '../fx/dates';
import { runNetWorthPoints, type ReportTable } from '../reporting';
import { measureFxEffect } from './fx-effect';
import { balanceChange, type Comparison, type GoodDirection } from './key-figure-change';
import { netWorthTrendDates } from './net-worth';
import type { ProfitAndLossRow, ProfitAndLossRowId } from './profit-and-loss';
import { isIncomplete, type AnalyticsReading } from './reading';

/**
 * The Profit and loss's bridge from Net cash flow to Net worth (spec #421): the rows after Net
 * cash flow, read from balances rather than flows. Each opens the Accounts rather than a
 * Drill-down, has no Category group, counts the Accounts left out for want of an FX rate, and is
 * compared whenever the Account data reaches back to the Comparison period's start
 * (`balanceChange`).
 *
 * - The FX effect, measured (`./fx-effect.ts`, ADR-0041), shown when an Account outside the Base
 *   currency holds or moves money in the Period or its Comparison period, even at zero.
 * - Other balance changes: the change in Net worth less Net cash flow less the FX effect, shown
 *   only when not zero in the Period or its Comparison period (opening balances, Balance
 *   snapshots, Accounts with no FX rate).
 * - The change in Net worth: Net worth at the end of the Period less Net worth at its start, the
 *   computed balances Net worth reads (ADR-0014), each date's at that date's FX rate (ADR-0002).
 */

/** What the bridge reads besides its Period: the Comparison period, and Net worth over the Period. */
export interface BridgeLoads {
  comparison: Promise<Comparison>;
  /** Net worth at the Period's start, then at each interval's end (`netWorthTrend`). */
  trend: Promise<ReportTable>;
}

/** Net cash flow, the row the bridge starts from. */
export interface NetCashFlowFigures {
  value: number;
  /** Over the Comparison period, whether it is compared or not. */
  earlier: number;
  /** Per interval of the Period. */
  perInterval: number[];
}

/** A figure over the Period, over the Comparison period, and per interval. */
interface Figures {
  value: number;
  earlier: number;
  perInterval: number[];
}

/** The Comparison period's start (the end of the day before) and its end. */
function comparisonDates({ period }: Comparison): [string, string] {
  return [addDays(period.from, -1), period.to];
}

/** Net worth at the Comparison period's start and at its end. */
function comparisonTrend(ctx: ServiceContext, comparison: Comparison): Promise<ReportTable> {
  return runNetWorthPoints(
    ctx,
    comparison.reading.grain,
    comparisonDates(comparison).map((date) => ({ key: date, label: date, date, isPartial: false })),
  );
}

/** Net worth's change from a trend's first point to its last; nothing with no Account. */
const changeOver = ({ rowTotals }: ReportTable): number =>
  (rowTotals.at(-1) ?? 0) - (rowTotals[0] ?? 0);

/** Each step of a trend: a point less the one before it, none with no Account. */
const stepsOf = ({ rowTotals }: ReportTable, count: number): number[] =>
  Array.from(
    { length: count },
    (_, index) => (rowTotals[index + 1] ?? 0) - (rowTotals[index] ?? 0),
  );

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

/** A row of the bridge: against the Comparison period, a point per interval, opening the Accounts. */
function balanceRow(
  { reading, comparison }: { reading: AnalyticsReading; comparison: Comparison },
  row: { id: ProfitAndLossRowId; label: string; goodDirection: GoodDirection; unconverted: number },
  { value, earlier, perInterval }: Figures,
): ProfitAndLossRow {
  const change = balanceChange(comparison, [value, earlier], {
    goodDirection: row.goodDirection,
    href: accountsHref({ date: comparison.period.to }),
  });
  return {
    id: row.id,
    kind: 'balance',
    label: row.label,
    value,
    href: accountsHref({ date: reading.to }),
    unconverted: row.unconverted,
    earlier: change === null ? null : earlier,
    change,
    sparkline: reading.intervals.map((interval, index) => ({
      label: interval.label,
      value: perInterval[index] ?? 0,
      isPartial: isIncomplete(interval),
    })),
  };
}

/** The bridge's rows, in order, after Net cash flow. */
export async function bridgeRows(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  loads: BridgeLoads,
  netCashFlowLoad: Promise<NetCashFlowFigures>,
): Promise<ProfitAndLossRow[]> {
  const comparison = await loads.comparison;
  const [trend, earlierTrend, fx, earlierFx, netCashFlow] = await Promise.all([
    loads.trend,
    comparisonTrend(ctx, comparison),
    measureFxEffect(ctx, netWorthTrendDates(reading)),
    measureFxEffect(ctx, comparisonDates(comparison)),
    netCashFlowLoad,
  ]);
  const count = reading.intervals.length;
  const netWorth: Figures = {
    value: changeOver(trend),
    earlier: changeOver(earlierTrend),
    perInterval: stepsOf(trend, count),
  };
  const fxEffect: Figures = {
    value: sum(fx.steps),
    earlier: sum(earlierFx.steps),
    perInterval: fx.steps,
  };
  // Whatever else moved Net worth, so the rows add up to its change by construction.
  const other: Figures = {
    value: netWorth.value - netCashFlow.value - fxEffect.value,
    earlier: netWorth.earlier - netCashFlow.earlier - fxEffect.earlier,
    perInterval: netWorth.perInterval.map(
      (step, index) =>
        step - (netCashFlow.perInterval[index] ?? 0) - (fxEffect.perInterval[index] ?? 0),
    ),
  };
  const context = { reading, comparison };
  const unconverted = trend.unconvertedCount;
  return [
    ...(fx.isExposed || earlierFx.isExposed
      ? [
          balanceRow(
            context,
            {
              id: 'fxEffect',
              label: 'FX effect',
              goodDirection: 'neither',
              unconverted: fx.unconverted,
            },
            fxEffect,
          ),
        ]
      : []),
    ...(other.value === 0 && other.earlier === 0
      ? []
      : [
          balanceRow(
            context,
            {
              id: 'otherBalanceChanges',
              label: 'Other balance changes',
              goodDirection: 'neither',
              unconverted,
            },
            other,
          ),
        ]),
    balanceRow(
      context,
      { id: 'netWorthChange', label: 'Change in Net worth', goodDirection: 'up', unconverted },
      netWorth,
    ),
  ];
}
