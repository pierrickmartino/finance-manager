import { analyticsAccountsHref, analyticsDrillUrl } from '@/lib/analytics/links';
import { dayInWords, periodDates } from '@/lib/analytics/period';
import { daysBetween } from '@/lib/dates';
import type { ServiceContext } from '../context';
import { addDays } from '../fx/dates';
import { runReportQuery, type ReportTable } from '../reporting';
import { periodKey, periodOf, type DateSpan } from '../reporting/periods';
import { reportQueryInput, type ReportQueryInput } from '../reporting/query';
import { byGroupType } from './by-group-type';
import { comparisonLabel, comparisonPeriod } from './comparison-period';
import type { DataStart } from './data-start';
import type { AnalyticsReading } from './reading';

/**
 * A figure's change line (spec #225, #204): Net cash flow and the Profit and loss rows over the
 * Period against the same figure over its Comparison period (GLOSSARY), Net worth against its
 * value at the end of the previous interval. There is no change when the Account data doesn't reach back to what it is
 * compared with: the Comparison period's start, or for Net worth the previous interval's end. A
 * flow's change also needs Transactions over nearly all of the Comparison period
 * (`MIN_FLOWS_COVERAGE`, ADR-0032): an Account opened with a balance long before its first
 * Transaction holds no flows for those days, so comparing with them would read as growth.
 */

/**
 * The share of the Comparison period the Transactions must cover for a flow to be compared with
 * it: nine tenths, so a few days' gap at its start (an Account's first statement) still compares.
 */
export const MIN_FLOWS_COVERAGE = 0.9;

export type ChangeDirection = 'up' | 'down' | 'flat';

/**
 * Which direction of change is good: up for Income, Profit, Net cash flow and Net worth, down for
 * Expense;
 * neither for a figure whose moves are neither good nor bad (the Profit and loss's Capital and
 * Unclassified).
 */
export type GoodDirection = 'up' | 'down' | 'neither';

/**
 * What a change's % is a share of: the earlier value when it is above zero (`positive`), or its
 * size whatever its sign (`size`), for Profit, so that a loss shrinking reads as a % up.
 */
export type PercentBase = 'positive' | 'size';

export interface KeyFigureChange {
  /** The figure less its earlier value, in CHF minor units. */
  amount: number;
  /**
   * The change as a share of the earlier value (0.25 for +25%); null unless it is above zero, or
   * for a figure measured against the earlier value's size (`PercentBase`), unless it is not zero.
   * Null too where a % says nothing (`MAX_PERCENT`): the sign flipped, or the base is tiny.
   */
  percent: number | null;
  direction: ChangeDirection;
  /**
   * Whether the change is good for this figure; null when it is neither good nor bad: the figure
   * has not moved, or no direction is good for it.
   */
  isGood: boolean | null;
  /** Those dates as the line says them: "vs 1–22 Oct". */
  label: string;
  /**
   * The Transactions of both stretches of days (the Period and its Comparison period), or for Net
   * worth the Accounts at the end of the previous interval.
   */
  href: string;
}

/** Net cash flow's flows: every non-Transfer flow, Capital included. */
export const EVERY_FLOW: BothStretchesFlows = { includeCapital: true };

/** What a Key figure's change is read from, over a reading. */
export interface Comparison {
  reading: AnalyticsReading;
  /** The Comparison period. */
  period: DateSpan;
  /** The first day any Account holds data; null when none does. */
  dataStart: string | null;
  /** The first Transaction's booking date: where flows start; null when there is none. */
  flowsStart: string | null;
  /**
   * Every flow of the Comparison period, a row per Category group type (`byGroupType`): all of
   * them for Net cash flow, each one for the Profit and loss's rows.
   */
  earlier: ReportTable;
}

const directionOf = (amount: number): ChangeDirection =>
  amount > 0 ? 'up' : amount < 0 ? 'down' : 'flat';

/** Past ten times the earlier value (1000%), the base is too small for a % to say anything. */
const MAX_PERCENT = 10;

function percentOf(amount: number, earlier: number, base: PercentBase): number | null {
  if (earlier === 0 || (base === 'positive' && earlier < 0)) return null;
  // From a gain to a loss, or back: no share of the one is the other.
  if (Math.sign(earlier + amount) === -Math.sign(earlier)) return null;
  const percent = amount / Math.abs(earlier);
  return Math.abs(percent) > MAX_PERCENT ? null : percent;
}

function changeOf(
  [value, earlier]: readonly [value: number, earlier: number],
  {
    period,
    today,
    goodDirection,
    percentBase = 'positive',
    href,
  }: {
    period: DateSpan;
    today: string;
    goodDirection: GoodDirection;
    percentBase?: PercentBase;
    href: string;
  },
): KeyFigureChange {
  const amount = value - earlier;
  const direction = directionOf(amount);
  return {
    amount,
    percent: percentOf(amount, earlier, percentBase),
    direction,
    isGood:
      direction === 'flat' || goodDirection === 'neither' ? null : direction === goodDirection,
    label: comparisonLabel(period, today),
    href,
  };
}

/** What any change against the Comparison period is read over. */
export type ComparisonWindow = Pick<Comparison, 'reading' | 'period' | 'dataStart' | 'flowsStart'>;

/** Which flows a both-stretches query reads: a Category group type filter, Capital or not. */
export type BothStretchesFlows = Pick<ReportQueryInput, 'filters' | 'includeCapital'>;

/**
 * Some flows over both stretches of days, by interval of the grain, a column per Category group
 * type: what a change line opens. From the Comparison period's start to today, leaving out the
 * days between the two stretches.
 */
export function bothStretchesQuery(
  { reading, period }: ComparisonWindow,
  flows: BothStretchesFlows,
): ReportQueryInput {
  const gap = { from: addDays(period.to, 1), to: addDays(reading.from, -1) };
  return {
    ...flows,
    dateRange: {
      kind: 'fixed',
      from: period.from,
      to: reading.to,
      ...(gap.from <= gap.to ? { except: gap } : {}),
    },
    rows: reading.grain,
    columns: 'categoryGroupType',
  };
}

/**
 * Starts reading what the Key figures' and the Profit and loss's changes compare with, over a
 * reading, given where the data starts: any Account's (`DataStart.accountData`) and the flows'
 * (`DataStart.firstTransaction`).
 */
export async function loadComparison(
  ctx: ServiceContext,
  reading: AnalyticsReading,
  dataStart: DataStart,
): Promise<Comparison> {
  const period = comparisonPeriod(reading.period, { from: reading.from, to: reading.to });
  const earlier = await runReportQuery(
    ctx,
    byGroupType({ kind: 'fixed', from: period.from, to: period.to }),
  );
  return {
    reading,
    period,
    dataStart: dataStart.accountData,
    flowsStart: dataStart.firstTransaction,
    earlier,
  };
}

const reachesBack = ({ dataStart }: Pick<Comparison, 'dataStart'>, date: string) =>
  dataStart !== null && dataStart <= date;

/** Whether the Transactions cover enough of the Comparison period to compare flows with it. */
function flowsCover({ period, flowsStart }: Pick<Comparison, 'period' | 'flowsStart'>): boolean {
  if (flowsStart === null || flowsStart > period.to) return false;
  if (flowsStart <= period.from) return true;
  const covered = daysBetween(flowsStart, period.to) + 1;
  return covered / (daysBetween(period.from, period.to) + 1) >= MIN_FLOWS_COVERAGE;
}

/**
 * Why the flows have no change, where the reader should be told (the Net cash flow Key figure,
 * the Profit and loss): the Transactions start too late into the Comparison period, or after it
 * (All time, which has nothing before it). Null when they compare, or there are no Transactions.
 */
export function flowsComparisonNote(comparison: ComparisonWindow): string | null {
  const { flowsStart } = comparison;
  if (flowsStart === null || flowsCover(comparison)) return null;
  return `Not compared: Transactions start ${periodDates({ from: flowsStart, to: flowsStart })}`;
}

/**
 * A flow's change against its value over the Comparison period, opening `href` (the Transactions
 * of both stretches); null when the Transactions cover too little of it (`flowsComparisonNote`
 * says so). Only the Transactions decide: flows are theirs, and an Account opened a few days into
 * the Comparison period with its first statement still compares, as ADR-0032 allows. Net worth,
 * which compares balances, keeps the Account data's rule (`netWorthChange`).
 */
export function periodChange(
  window: ComparisonWindow,
  values: readonly [value: number, earlier: number],
  options: { goodDirection: GoodDirection; percentBase?: PercentBase; href: string },
): KeyFigureChange | null {
  const { reading, period } = window;
  if (!flowsCover(window)) return null;
  return changeOf(values, { ...options, period, today: reading.to });
}

/** Whether the Account data reaches back to the Comparison period's start: balances compare. */
export const comparesBalances = ({ dataStart, period }: ComparisonWindow): boolean =>
  reachesBack({ dataStart }, period.from);

/** Whether the Transactions cover the Comparison period: flows compare. */
export const comparesFlows = (window: ComparisonWindow): boolean => flowsCover(window);

/**
 * A balance figure's change against its value over the Comparison period (the Profit and loss's
 * change in Net worth), opening `href`; null when the Account data doesn't reach back to the
 * Comparison period's start, the rule Net worth follows. A balance is not a flow, so how much of
 * the Comparison period the Transactions cover (ADR-0032) doesn't decide.
 */
export function balanceChange(
  window: ComparisonWindow,
  values: readonly [value: number, earlier: number],
  options: { goodDirection: GoodDirection; href: string },
): KeyFigureChange | null {
  const { reading, period } = window;
  if (!comparesBalances(window)) return null;
  return changeOf(values, { ...options, period, today: reading.to });
}

/**
 * Net cash flow's change against the Comparison period, opening every flow of both stretches;
 * null when the data doesn't reach back. The Profit and loss's Net cash flow row reads the same.
 */
export function netCashFlowChange(comparison: Comparison, value: number): KeyFigureChange | null {
  const both = reportQueryInput.parse(bothStretchesQuery(comparison, EVERY_FLOW));
  return periodChange(comparison, [value, comparison.earlier.total ?? 0], {
    goodDirection: 'up',
    href: analyticsDrillUrl(comparison.reading.page, both, { withPeriodSubtotals: true }),
  });
}

/**
 * Net worth's change against its value at the end of the previous interval, read off the Net
 * worth trend (a point per interval end, then today); null when the data doesn't reach back.
 */
export function netWorthChange(
  comparison: Comparison,
  trend: ReportTable,
  value: number,
): KeyFigureChange | null {
  const { grain, to: today } = comparison.reading;
  const end = addDays(periodOf(today, grain).from, -1);
  if (!reachesBack(comparison, end)) return null;
  const row = trend.rows.findIndex((header) => header.key === periodKey(end, grain));
  if (row < 0) return null;
  return changeOf([value, trend.rowTotals[row] ?? 0], {
    period: { from: end, to: end },
    today,
    goodDirection: 'up',
    href: analyticsAccountsHref(comparison.reading.page, end),
  });
}

/**
 * Net worth's change over the Period: today's against the trend's first point, the end of the day
 * before it starts, as the Profit and loss's foot reads it; null when the data doesn't reach back.
 */
export function netWorthPeriodChange(
  comparison: Comparison,
  trend: ReportTable,
  value: number,
): KeyFigureChange | null {
  const { from, to: today } = comparison.reading;
  const start = addDays(from, -1);
  const first = trend.rowTotals[0];
  if (first === undefined || first === null || !reachesBack(comparison, start)) return null;
  const change = changeOf([value, first], {
    period: { from: start, to: start },
    today,
    goodDirection: 'up',
    href: analyticsAccountsHref(comparison.reading.page, start),
  });
  return { ...change, label: `since ${dayInWords(from, true)}` };
}
