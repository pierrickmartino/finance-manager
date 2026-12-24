import type { PercentBase } from '@/lib/reporting/percent-of';
import { analyticsDrillUrl } from '@/lib/analytics/links';
import type { ServiceContext } from '../context';
import { runReportQuery, type ReportTable } from '../reporting';
import { getClassificationProgress } from '../transactions/unclassified';
import type { AxisSelector, CellRef } from '../reporting/cell-ref';
import { reportQueryInput } from '../reporting/query';
import {
  byGroupType,
  cellCount,
  hasTransactions,
  typeTotal,
  type GroupTypeKey,
} from './by-group-type';
import { cellOf } from './figures';
import { flowFigures } from './flow-figures';
import {
  bothStretchesQuery,
  comparesFlows,
  EVERY_FLOW,
  flowsComparisonNote,
  periodChange,
  type GoodDirection,
  type KeyFigureChange,
} from './key-figure-change';
import type { SparklinePoint } from './key-figure-sparklines';
import { bridgeRows, type BridgeLoads, type BridgeFigures } from './profit-and-loss-bridge';
import { isIncomplete, type AnalyticsReading } from './reading';

/**
 * Analytics' Profit and loss (GLOSSARY: Profit and loss; spec #247): a short statement of the
 * whole Period, totals only. Income, Expense (shown positive), Profit (Income − Expense), Capital
 * netted over all its groups (only when the Period, or the Comparison period it is compared with, has
 * any), Unclassified (only when the Period has any) and Net cash flow
 * (Profit + Capital + Unclassified), then the bridge to Net worth: the FX effect, the Valuation
 * effect, Other balance changes and the change in Net worth (`./profit-and-loss-bridge.ts`). Its flows read the Net cash flow section's query by Category group
 * type (every non-Transfer flow, Capital included), so its Net cash flow is that section's total;
 * Transfers, whole or Split-line sides, are left out and Split lines count by their own Category.
 *
 * Each row's change against the Comparison period follows the Key figures' rule, read from the
 * same loads, Profit's % too; Capital's and Unclassified's changes are neither good nor bad. The
 * bridge's rows are balances, not flows: they compare by the Account data alone.
 */

export const PROFIT_AND_LOSS = 'Profit and loss';

export type ProfitAndLossRowId =
  | 'income'
  | 'expense'
  | 'profit'
  | 'capital'
  | 'unclassified'
  | 'netCashFlow'
  | 'fxEffect'
  | 'valuationEffect'
  | 'otherBalanceChanges'
  | 'netWorthChange';

/**
 * What a row reads: a flow, read by Category group type from the Period's Transactions, or a
 * balance, read from the Accounts' balances at the Period's start and end (the bridge to Net
 * worth).
 */
export type ProfitAndLossRowKind = 'flow' | 'balance';

/** A part of a row's amount, said under it: an Account of the FX effect, Real Estate. */
export interface ProfitAndLossPart {
  label: string;
  /** CHF minor units. */
  value: number;
  /** The page the part opens, when it has one. */
  href?: string;
}

export interface ProfitAndLossRow {
  id: ProfitAndLossRowId;
  kind: ProfitAndLossRowKind;
  label: string;
  /** Over the Period, CHF minor units. Expense is what went out, net of refunds, as a positive amount. */
  value: number;
  /**
   * What the amount opens: a flow its Drill-down over the Period, which adds up to it; a balance the Accounts,
   * the Valuation effect what has a value: its Real Estate (or the Real Estate section when
   * several have one), the Pension page for Life policies, the Accounts when both do.
   */
  href: string;
  /** A flow's Transactions, or a balance's Accounts, left out for want of an FX rate. */
  unconverted: number;
  /**
   * What makes the amount up, said under it: the FX effect's Accounts, the Valuation effect's Real
   * Estate and Life policies when both have a value; none for any other row.
   */
  parts: readonly ProfitAndLossPart[];
  /**
   * Over the Comparison period, CHF minor units, as `value` is read; null when the Account data
   * doesn't reach back to the Comparison period.
   */
  earlier: number | null;
  /**
   * Against its value over the Comparison period, a flow's opening the Transactions of both
   * stretches, a balance's the Accounts; null when the Account data doesn't reach back to the
   * Comparison period (for a flow, when the Transactions cover too little of it).
   */
  change: KeyFigureChange | null;
  /**
   * The row per interval of the Period, as `value` is read (Expense positive): its incomplete
   * first and last intervals partial (ADR-0016). Its points add up to `value`.
   */
  sparkline: SparklinePoint[];
}

export interface AnalyticsProfitAndLoss {
  /** The statement's rows, in order: the flows down to Net cash flow, then the bridge to Net worth. */
  rows: ProfitAndLossRow[];
  /** Why no row has a change, where the reader should be told (`flowsComparisonNote`); else null. */
  comparisonNote: string | null;
  /**
   * How many of the Period's Transactions are still Unclassified, counted or not for want of an
   * FX rate: what the Unclassified row's way to the Unclassified page says. Zero with none.
   */
  toClassify: number;
  /** How many are Unclassified in all, whatever their date: what the Unclassified page lists. */
  toClassifyInAll: number;
}

/** The Period's totals by Category group type, Expense shown positive, and Profit. */
interface GroupTotals {
  income: number;
  expense: number;
  profit: number;
  capital: number;
  unclassified: number;
}

interface RowDefinition {
  id: ProfitAndLossRowId;
  label: string;
  /**
   * Its row of the report by Category group type (absent for all of them): what its amount adds
   * up, and what its Drill-down and its change line list.
   */
  selector?: AxisSelector;
  /** Which direction of its change is good: more spending never is. */
  goodDirection: GoodDirection;
  /** What its change's % is a share of; the earlier value when above zero unless it says. */
  percentBase?: PercentBase;
  valueOf: (totals: GroupTotals) => number;
  /**
   * Shown only when the Period has some Transactions in it: Unclassified; and Capital, unless the
   * Comparison period it is compared with has some. A row of zeros says nothing.
   */
  isOptional?: true;
}

/** Net cash flow: every non-Transfer flow. */
const netCashFlowOf = (t: GroupTotals): number => t.profit + t.capital + t.unclassified;

const ROWS: readonly RowDefinition[] = [
  {
    id: 'income',
    label: 'Income',
    selector: 'income',
    goodDirection: 'up',
    valueOf: (t) => t.income,
  },
  {
    id: 'expense',
    label: 'Expense',
    selector: 'expense',
    goodDirection: 'down',
    valueOf: (t) => t.expense,
  },
  {
    id: 'profit',
    label: 'Profit',
    selector: { except: ['capital', null] },
    goodDirection: 'up',
    // Like the Profit Key figure: often a loss before.
    percentBase: 'size',
    valueOf: (t) => t.profit,
  },
  // A property sale or a classification backlog is neither good nor bad.
  {
    id: 'capital',
    label: 'Capital',
    selector: 'capital',
    goodDirection: 'neither',
    valueOf: (t) => t.capital,
    isOptional: true,
  },
  {
    id: 'unclassified',
    label: 'Unclassified',
    selector: null,
    goodDirection: 'neither',
    valueOf: (t) => t.unclassified,
    isOptional: true,
  },
  {
    id: 'netCashFlow',
    label: 'Net cash flow',
    goodDirection: 'up',
    valueOf: netCashFlowOf,
  },
];

/** Group totals from each Category group type's amount as booked. */
function groupTotals(booked: (type: GroupTypeKey) => number): GroupTotals {
  const flows = flowFigures(booked('income'), booked('expense'));
  return { ...flows, capital: booked('capital'), unclassified: booked(null) };
}

/** A report's totals by Category group type. */
const totalsOf = (report: ReportTable): GroupTotals =>
  groupTotals((type) => typeTotal(report, type));

/** Each interval's totals by Category group type, from the report with a column per interval. */
function totalsPerInterval(
  report: ReportTable,
  reading: AnalyticsReading,
): { label: string; isPartial: boolean; totals: GroupTotals }[] {
  const cell = cellOf(report);
  return reading.intervals.map((interval) => ({
    label: interval.label,
    isPartial: isIncomplete(interval),
    // An interval with nothing of a type booked nets nothing.
    totals: groupTotals((type) => cell(type, interval.key) ?? 0),
  }));
}

/** The row's cell of the Period's report, a row per Category group type. */
const periodCell = ({ selector }: RowDefinition): CellRef =>
  selector === undefined ? {} : { row: selector };

/** The row's cell of the both-stretches report, a column per Category group type. */
const bothCell = ({ selector }: RowDefinition): CellRef => ({
  ...(selector === undefined ? {} : { column: selector }),
  withPeriodSubtotals: true,
});

/**
 * The statement over the reading, each row against the Comparison period the Key figures read
 * (`loadComparison`, shared). Its Net cash flow is the Net cash flow Key figure's, over the same
 * Period; its bridge reads the Net worth trend the Key figures read when it follows the page.
 */
export async function profitAndLoss(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  loads: BridgeLoads,
): Promise<AnalyticsProfitAndLoss> {
  const reportLoad = runReportQuery(ctx, byGroupType(reading.range));
  const perIntervalLoad = runReportQuery(ctx, byGroupType(reading.range, reading.grain));
  const netCashFlow: Promise<BridgeFigures> = Promise.all([
    reportLoad,
    perIntervalLoad,
    loads.comparison,
  ]).then(([periodReport, intervalReport, { earlier }]) => ({
    value: netCashFlowOf(totalsOf(periodReport)),
    earlier: netCashFlowOf(totalsOf(earlier)),
    perInterval: totalsPerInterval(intervalReport, reading).map(({ totals }) =>
      netCashFlowOf(totals),
    ),
  }));
  const [report, perInterval, comparison, bridge, progress] = await Promise.all([
    reportLoad,
    perIntervalLoad,
    loads.comparison,
    bridgeRows(ctx, reading, loads, netCashFlow),
    getClassificationProgress(ctx),
  ]);
  const intervals = totalsPerInterval(perInterval, reading);
  const counts = await Promise.all(ROWS.map((row) => cellCount(ctx, report, periodCell(row))));
  const totals = totalsOf(report);
  const earlierTotals = totalsOf(comparison.earlier);
  const both = reportQueryInput.parse(bothStretchesQuery(comparison, EVERY_FLOW));
  const rowOf = (definition: RowDefinition, index: number): ProfitAndLossRow => {
    const { id, label, goodDirection, percentBase, valueOf } = definition;
    const [value, earlier] = [valueOf(totals), valueOf(earlierTotals)];
    const change = periodChange(comparison, [value, earlier], {
      goodDirection,
      percentBase,
      href: analyticsDrillUrl(reading.page, both, bothCell(definition)),
    });
    return {
      id,
      kind: 'flow',
      label,
      value,
      href: analyticsDrillUrl(reading.page, report.query, periodCell(definition)),
      unconverted: counts[index]?.unconverted ?? 0,
      parts: [],
      earlier: change === null ? null : earlier,
      change,
      sparkline: intervals.map(({ label, isPartial, totals: atInterval }) => ({
        label,
        value: valueOf(atInterval),
        isPartial,
      })),
    };
  };
  const unclassified = counts[ROWS.findIndex(({ id }) => id === 'unclassified')];
  /** Counted or not, even if they net to zero; an amount only the Comparison period has counts too. */
  const isShown = ({ id, isOptional, valueOf }: RowDefinition, index: number): boolean =>
    !isOptional ||
    hasTransactions(counts[index]!) ||
    (id === 'capital' && comparesFlows(comparison) && valueOf(earlierTotals) !== 0);
  return {
    comparisonNote: flowsComparisonNote(comparison),
    toClassify: unclassified ? unclassified.counted + unclassified.unconverted : 0,
    toClassifyInAll: progress.unclassified,
    rows: [
      ...ROWS.flatMap((definition, index) =>
        isShown(definition, index) ? [rowOf(definition, index)] : [],
      ),
      ...bridge,
    ],
  };
}
