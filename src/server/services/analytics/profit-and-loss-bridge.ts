import { analyticsAccountsHref } from '@/lib/analytics/links';
import { PENSION_PATH } from '@/lib/pension/links';
import { REAL_ESTATE_SECTION_HREF, realEstatePath } from '@/lib/real-estate/links';
import type { ServiceContext } from '../context';
import { addDays } from '../fx/dates';
import { runNetWorthPoints, type ReportTable } from '../reporting';
import { sum } from './figures';
import { measureFxEffect } from './fx-effect';
import {
  balanceChange,
  comparesBalances,
  type Comparison,
  type GoodDirection,
} from './key-figure-change';
import { netWorthTrendDates } from './net-worth';
import type { ProfitAndLossPart, ProfitAndLossRow, ProfitAndLossRowId } from './profit-and-loss';
import { isIncomplete, type AnalyticsReading } from './reading';
import {
  measureValuationEffect,
  type ValuationEffect,
  type ValuationMoves,
} from './valuation-effect';

/**
 * The Profit and loss's bridge from Net cash flow to Net worth (spec #421): the rows after Net
 * cash flow, read from balances rather than flows. Each opens the Accounts rather than a
 * Drill-down (the Valuation effect opens what has a value), has no Category group, counts the
 * Accounts left out for want of an FX rate, and is compared whenever the Account data reaches back
 * to the Comparison period's start (`balanceChange`).
 *
 * - The FX effect, measured (`./fx-effect.ts`, ADR-0041), shown when an Account outside the Base
 *   currency holds or moves money in the Period or its Comparison period, even at zero.
 * - The Valuation effect, measured (`./valuation-effect.ts`, ADR-0045, ADR-0048), shown when any
 *   Real Estate or Life policy has a value in the Period or its Comparison period, even at zero. It
 *   opens its Real Estate (the Real Estate section of the Mortgages page when several have a value),
 *   or the Pension page for Life policies. When both have a value it opens the Accounts, which list
 *   both, and what each did is said under it, opening its own page.
 * - Other balance changes: the change in Net worth less Net cash flow, the FX effect and the
 *   Valuation effect, shown only when not zero in the Period, or in a Comparison period it is
 *   compared with (opening
 *   balances, Balance snapshots, Accounts with no FX rate).
 * - The change in Net worth: Net worth at the end of the Period less Net worth at its start, the
 *   computed balances Net worth reads (ADR-0014), each date's at that date's FX rate (ADR-0002).
 */

/** What the bridge reads besides its Period: the Comparison period, and Net worth over the Period. */
export interface BridgeLoads {
  comparison: Promise<Comparison>;
  /** Net worth at the Period's start, then at each interval's end (`netWorthTrend`). */
  trend: Promise<ReportTable>;
}

/** A figure over the Period, over the Comparison period, and per interval: Net cash flow's too. */
export interface BridgeFigures {
  value: number;
  /** Over the Comparison period, whether it is compared or not. */
  earlier: number;
  /** Per interval of the Period. */
  perInterval: number[];
}

/** A row of the bridge, shown when `isShown` holds for its figures. */
interface BridgeRow {
  id: ProfitAndLossRowId;
  label: string;
  goodDirection: GoodDirection;
  unconverted: number;
  isShown: (figures: BridgeFigures) => boolean;
  figures: BridgeFigures;
  /** What makes it up, said under it (the FX effect's Accounts, the Valuation effect's kinds). */
  parts?: readonly ProfitAndLossPart[];
  /** What the row and its change open, when not the Accounts on their stretch's last day. */
  href?: string;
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

/** A row of the bridge: against the Comparison period, a point per interval, opening the Accounts. */
function balanceRow(
  { reading, comparison }: { reading: AnalyticsReading; comparison: Comparison },
  { figures: { value, earlier, perInterval }, ...row }: BridgeRow,
): ProfitAndLossRow {
  const change = balanceChange(comparison, [value, earlier], {
    goodDirection: row.goodDirection,
    href: row.href ?? analyticsAccountsHref(reading.page, comparison.period.to),
  });
  return {
    id: row.id,
    kind: 'balance',
    label: row.label,
    value,
    href: row.href ?? analyticsAccountsHref(reading.page, reading.to),
    unconverted: row.unconverted,
    parts: row.parts ?? [],
    earlier: change === null ? null : earlier,
    change,
    sparkline: reading.intervals.map((interval, index) => ({
      label: interval.label,
      value: perInterval[index] ?? 0,
      isPartial: isIncomplete(interval),
    })),
  };
}

/** One kind's moves over the Period, over the Comparison period and per interval. */
const movesOver = (moves: ValuationMoves, earlier: ValuationMoves): BridgeFigures => ({
  value: sum(moves.steps),
  earlier: sum(earlier.steps),
  perInterval: moves.steps,
});

/** The Valuation effect's row: Real Estate and Life policies together, told apart when both count. */
function valuationRow(over: ValuationEffect, earlier: ValuationEffect): BridgeRow {
  const realEstateIds = [...new Set([...over.realEstate.valued, ...earlier.realEstate.valued])];
  const hasLifePolicies =
    over.lifePolicies.valued.length > 0 || earlier.lifePolicies.valued.length > 0;
  const realEstate = movesOver(over.realEstate, earlier.realEstate);
  const lifePolicies = movesOver(over.lifePolicies, earlier.lifePolicies);
  const realEstateHref =
    realEstateIds.length === 1 ? realEstatePath(realEstateIds[0]!) : REAL_ESTATE_SECTION_HREF;
  const hasBoth = realEstateIds.length > 0 && hasLifePolicies;
  const parts: ProfitAndLossPart[] = [
    { label: 'Real Estate', value: realEstate.value, href: realEstateHref },
    { label: 'Life policies', value: lifePolicies.value, href: PENSION_PATH },
  ];
  const onlyHref = hasLifePolicies ? PENSION_PATH : realEstateHref;
  return {
    id: 'valuationEffect',
    label: 'Valuation effect',
    goodDirection: 'neither',
    unconverted: 0,
    isShown: () => realEstateIds.length > 0 || hasLifePolicies,
    figures: {
      value: realEstate.value + lifePolicies.value,
      earlier: realEstate.earlier + lifePolicies.earlier,
      perInterval: realEstate.perInterval.map(
        (step, index) => step + (lifePolicies.perInterval[index] ?? 0),
      ),
    },
    parts: hasBoth ? parts.filter((part) => part.value !== 0) : [],
    href: hasBoth ? undefined : onlyHref,
  };
}

/** The bridge's rows, in order, after Net cash flow. */
export async function bridgeRows(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  loads: BridgeLoads,
  netCashFlowLoad: Promise<BridgeFigures>,
): Promise<ProfitAndLossRow[]> {
  const comparison = await loads.comparison;
  const dates = netWorthTrendDates(reading);
  const [trend, earlierTrend, fx, earlierFx, valuations, earlierValuations, netCashFlow] =
    await Promise.all([
      loads.trend,
      comparisonTrend(ctx, comparison),
      measureFxEffect(ctx, dates),
      measureFxEffect(ctx, comparisonDates(comparison)),
      measureValuationEffect(ctx, dates),
      measureValuationEffect(ctx, comparisonDates(comparison)),
      netCashFlowLoad,
    ]);
  const count = reading.intervals.length;
  const netWorth: BridgeFigures = {
    value: changeOver(trend),
    earlier: changeOver(earlierTrend),
    perInterval: stepsOf(trend, count),
  };
  const fxEffect: BridgeFigures = {
    value: sum(fx.steps),
    earlier: sum(earlierFx.steps),
    perInterval: fx.steps,
  };
  const valuationEffect = valuationRow(valuations, earlierValuations);
  const explained = [netCashFlow, fxEffect, valuationEffect.figures];
  // Whatever else moved Net worth, so the rows add up to its change by construction.
  const other: BridgeFigures = {
    value: explained.reduce((rest, figures) => rest - figures.value, netWorth.value),
    earlier: explained.reduce((rest, figures) => rest - figures.earlier, netWorth.earlier),
    perInterval: netWorth.perInterval.map((step, index) =>
      explained.reduce((rest, figures) => rest - (figures.perInterval[index] ?? 0), step),
    ),
  };
  const context = { reading, comparison };
  const unconverted = trend.unconvertedCount;
  // A Comparison period nothing is compared with is no reason to show a row of zeros.
  const isCompared = comparesBalances(comparison);
  const rows: BridgeRow[] = [
    {
      id: 'fxEffect',
      label: 'FX effect',
      goodDirection: 'neither',
      unconverted: fx.unconverted,
      isShown: () => fx.isExposed || earlierFx.isExposed,
      figures: fxEffect,
      parts: fx.parts,
    },
    valuationEffect,
    {
      id: 'otherBalanceChanges',
      label: 'Other balance changes',
      goodDirection: 'neither',
      unconverted,
      isShown: ({ value, earlier }) => value !== 0 || (isCompared && earlier !== 0),
      figures: other,
    },
    {
      id: 'netWorthChange',
      label: 'Change in Net worth',
      goodDirection: 'up',
      unconverted,
      isShown: () => true,
      figures: netWorth,
    },
  ];
  return rows.filter((row) => row.isShown(row.figures)).map((row) => balanceRow(context, row));
}
