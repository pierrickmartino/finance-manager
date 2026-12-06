import type { ReportHeader } from '@/server/services/reporting';
import type { TimeAxis } from '@/server/services/reporting/query';
import { periodSumDrill, type ChartSource } from './chart-data';
import { drillUrl } from './drill-link';
import type { FlowSlots, FlowSource } from './flow-source';
import { intervalPairsOf } from './bars-flow';
import { periodWords } from './period-words';

/**
 * Spending insights on Analytics (GLOSSARY: Analytics): the last complete month's spending against
 * the months before it, worked out from their income and expense. Amounts in minor units.
 */

/** One period's money in and out, both as positive amounts. */
export interface MonthFlow {
  /** The period's key (`2025-03`, `2025-Q1`, `2025`). */
  key: string | null;
  label: string;
  /** The period is still running (its numbers will still change). */
  isPartial: boolean;
  income: number;
  expense: number;
  net: number;
}

/** The income and expense the insight reads, and where its figures drill down. */
export interface InsightFlow {
  months: MonthFlow[];
  /** The period each of its rows spans (`month`, `quarter` or `year`), read from the row keys. */
  period: TimeAxis;
  /** The latest full month's Transactions (null when every month is still running). */
  latestHref: string | null;
  /** The expense of every full month, subtotalled per month, for the insight's change. */
  changeHref: string | null;
}

/** The index of the last period that is over, or -1 when every one is still running. */
export function latestFullIndex(rows: Pick<ReportHeader, 'isPartial'>[]): number {
  return rows.findLastIndex((row) => !row.isPartial);
}

/**
 * The expense of the full months, with a subtotal per month: what the insight's change is
 * worked out from. Only for a sum whose rows are periods, as the subtotals are per period.
 */
function changeHref(data: ChartSource, expenseSlot: number): string | null {
  const byPeriod = periodSumDrill(data);
  if (!byPeriod) return null;
  const partial = data.rows.filter((row) => row.isPartial).map((row) => row.key);
  return drillUrl(byPeriod.drill, {
    row: { except: partial },
    column: data.columns[expenseSlot]!.key,
    withPeriodSubtotals: true,
  });
}

function monthsOf(data: ChartSource, slots: FlowSlots): MonthFlow[] {
  return intervalPairsOf(data, slots).map(({ key, label, isPartial, income, expense }) => ({
    key,
    label,
    isPartial,
    income,
    expense,
    net: income - expense,
  }));
}

/** The insight's flow: each period's income and expense, and the Drill-downs it opens. */
export function insightFlowOf({ data, slots }: FlowSource): InsightFlow {
  const latest = latestFullIndex(data.rows);
  return {
    months: monthsOf(data, slots),
    period: periodWords(data).noun,
    latestHref: latest === -1 ? null : (data.hrefs.rowTotals[latest] ?? null),
    changeHref: changeHref(data, slots.expenseSlot),
  };
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

const percent = (share: number): string => `${Math.round(Math.abs(share) * 100)}%`;

/** How far `latest` is from the average of `before`, as a share of it (0 when that is 0). */
export function changeOverAverage(latest: number, before: number[]): number {
  const average = sum(before) / before.length;
  return average === 0 ? 0 : (latest - average) / average;
}

const ADJECTIVES = {
  day: 'daily',
  month: 'monthly',
  quarter: 'quarterly',
  year: 'yearly',
} as const satisfies Record<TimeAxis, string>;

/** How many periods, in their unit: "3 months", "1 year". */
export function periodCount(count: number, period: TimeAxis): string {
  return `${count} ${period}${count === 1 ? '' : 's'}`;
}

/**
 * The insight callout: how the latest full month's spending compares with the full months
 * before it, and the share of income kept over them all, named by their count (left out with no
 * income). Null without
 * two full months. Its
 * detail comes in three parts, the change in the middle, so the change can link on its own.
 */
export function spendingInsight(
  months: MonthFlow[],
  period: TimeAxis = 'month',
): { headline: string; detail: [before: string, change: string, after: string] } | null {
  const full = months.filter((month) => !month.isPartial);
  const latest = full.at(-1);
  if (!latest || full.length < 2) return null;
  const before = full.slice(0, -1);
  const change = changeOverAverage(
    latest.expense,
    before.map((month) => month.expense),
  );
  const income = sum(full.map((month) => month.income));
  const isEasing = change <= 0;
  const average = ` your ${ADJECTIVES[period]} average`;
  // With nothing come in, no share of it was kept: the comparison stands alone.
  // The share kept is over every full month drawn, so it names them.
  const kept = percent((income - sum(full.map((month) => month.expense))) / income);
  const after =
    income <= 0
      ? `${average}.`
      : `${average}. Over these ${periodCount(full.length, period)} you kept ${kept} of what came in.`;
  return {
    headline: isEasing ? 'Spending is easing.' : 'Spending is running high.',
    detail: [
      `${latest.label} came in `,
      `${percent(change)} ${isEasing ? 'below' : 'above'}`,
      after,
    ],
  };
}

/** One full month's spending as the insight card draws it. */
export interface SpendingBar {
  label: string;
  expense: number;
  /** The bar's height, as a share of the tallest bar or the average line, whichever is higher. */
  share: number;
  /** The latest full month: the one the insight speaks of. */
  isLatest: boolean;
}

/**
 * The insight card's chart: each full month's spending, and the average line the latest is set
 * against (the full months before it, as in `spendingInsight`). Null without two full months.
 */
export function spendingBars(
  months: MonthFlow[],
): { bars: SpendingBar[]; average: number; averageShare: number } | null {
  const full = months.filter((month) => !month.isPartial);
  if (full.length < 2) return null;
  const before = full.slice(0, -1);
  const average = sum(before.map((month) => month.expense)) / before.length;
  const top = Math.max(average, ...full.map((month) => month.expense));
  const shareOf = (value: number): number => (top === 0 ? 0 : value / top);
  return {
    bars: full.map((month, index) => ({
      label: month.label,
      expense: month.expense,
      share: shareOf(month.expense),
      isLatest: index === full.length - 1,
    })),
    average,
    averageShare: shareOf(average),
  };
}

/**
 * A period label short enough to fit under its bar: a month's first three letters
 * ("October 2026" → "Oct"), a quarter's number ("Q3 2025" → "Q3"), a year whole ("2025"), a
 * day without its year ("14 Mar 2025" → "14 Mar").
 */
export function barLabel(label: string, period: TimeAxis): string {
  if (period === 'year') return label;
  if (period === 'day') return label.split(' ').slice(0, 2).join(' ');
  const first = label.split(' ')[0] ?? label;
  return period === 'month' ? first.slice(0, 3) : first;
}
