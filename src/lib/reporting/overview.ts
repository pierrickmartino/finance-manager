import type { ReportHeader } from '@/server/services/reporting';
import type { TimeAxis } from '@/lib/reporting/axes';
import { periodSumDrill, type ChartSource } from './chart-data';
import { drillUrl } from './drill-link';
import { incomeAndExpenseOf } from './flow-source';
import { intervalPairsOf } from './bars-flow';
import { asExpense } from './line-flow';
import { periodWords } from './period-words';

/**
 * Spending insights on Analytics (GLOSSARY: Analytics): the last complete month's spending against
 * the months before it, worked out from their income and what they spent. Amounts in minor units.
 */

/** One period's money in and out, both as positive amounts. */
export interface MonthFlow {
  /** The period's key (`2025-03`, `2025-Q1`, `2025`). */
  key: string | null;
  label: string;
  /** The period is still running (its numbers will still change). */
  isPartial: boolean;
  income: number;
  /** Expense plus the Unclassified money out: what "Spent" means on Analytics (ADR-0047). */
  spent: number;
  /** How much of `spent` is still Unclassified. */
  unclassified: number;
  /** The Drill-down of what it spent; null when nothing can drill. */
  spentHref: string | null;
}

/** The income and spending the insight reads, and where its figures drill down. */
export interface InsightFlow {
  months: MonthFlow[];
  /** The period each of its rows spans (`month`, `quarter` or `year`), read from the row keys. */
  period: TimeAxis;
  /** The latest full month's Transactions (null when every month is still running). */
  latestHref: string | null;
  /** What every full month spent, subtotalled per month, for the insight's change. */
  changeHref: string | null;
}

/** The index of the last period that is over, or -1 when every one is still running. */
export function latestFullIndex(rows: Pick<ReportHeader, 'isPartial'>[]): number {
  return rows.findLastIndex((row) => !row.isPartial);
}

/** Every column but Income: Expense and the Unclassified money out. */
const SPENDING = { except: ['income'] };

/**
 * What the full months spent, with a subtotal per month: what the insight's change is
 * worked out from. Only for a sum whose rows are periods, as the subtotals are per period.
 */
function changeHref(data: ChartSource): string | null {
  const byPeriod = periodSumDrill(data);
  if (!byPeriod) return null;
  const partial = data.rows.filter((row) => row.isPartial).map((row) => row.key);
  return drillUrl(byPeriod.drill, {
    row: { except: partial },
    column: SPENDING,
    withPeriodSubtotals: true,
  });
}

function monthsOf(data: ChartSource): MonthFlow[] {
  const flow = incomeAndExpenseOf(data);
  const slot = data.columns.findIndex((column) => column.key === null);
  return intervalPairsOf(flow.data, flow.slots).map((pair, r) => {
    const unclassified = slot === -1 ? 0 : asExpense(data.cells[r]?.[slot]);
    return {
      key: pair.key,
      label: pair.label,
      isPartial: pair.isPartial,
      income: pair.income,
      spent: pair.expense + unclassified,
      unclassified,
      spentHref: data.drill ? drillUrl(data.drill, { row: pair.key, column: SPENDING }) : null,
    };
  });
}

/**
 * The insight's flow, from a report by Category group type (Income, Expense, and the Unclassified
 * money out as its `null` column): each period's income and spending, and the Drill-downs it opens.
 */
export function insightFlowOf(data: ChartSource): InsightFlow {
  const latest = latestFullIndex(data.rows);
  return {
    months: monthsOf(data),
    period: periodWords(data).noun,
    latestHref: latest === -1 ? null : (data.hrefs.rowTotals[latest] ?? null),
    changeHref: changeHref(data),
  };
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

const percent = (share: number): string => `${Math.round(Math.abs(share) * 100)}%`;

/** How far `latest` is from the average of `before`, as a share of it (0 when that is 0). */
export function changeOverAverage(latest: number, before: number[]): number {
  const average = sum(before) / before.length;
  return average === 0 ? 0 : (latest - average) / average;
}

/** How many periods, in their unit: "3 months", "1 year". */
export function periodCount(count: number, period: TimeAxis): string {
  return `${count} ${period}${count === 1 ? '' : 's'}`;
}

/** The full periods the latest is set against, in words: "the 11 months before". */
export const periodsBefore = (count: number, period: TimeAxis): string =>
  count === 1 ? `the ${period} before` : `the ${count} ${period}s before`;

/** What came in against what was spent over some periods, as a sentence; none with no income. */
function keptSentence(income: number, spent: number, over: string): string {
  if (income <= 0) return '';
  const kept = (income - spent) / income;
  return kept < 0
    ? ` Over these ${over} you spent ${percent(kept)} more than came in.`
    : ` Over these ${over} you kept ${percent(kept)} of what came in.`;
}

/**
 * The insight callout: how the latest full month's spending compares with the full months
 * before it, and the share of income kept over them all, or overspent, named by their count (left
 * out with no income). Its headline names the month and claims no trend: one month against an
 * average is not one (ADR-0047). Null without two full months. Its detail comes in three parts,
 * the change in the middle, so the change can link on its own.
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
    latest.spent,
    before.map((month) => month.spent),
  );
  const income = sum(full.map((month) => month.income));
  const spent = sum(full.map((month) => month.spent));
  // The share kept is over every full month drawn, so it names them.
  const kept = keptSentence(income, spent, periodCount(full.length, period));
  const average =
    before.length === 1
      ? ` ${periodsBefore(1, period)}`
      : ` the average of ${periodsBefore(before.length, period)}`;
  return {
    headline: `Spending in ${latest.label}`,
    detail: [
      `${latest.label} came in `,
      `${percent(change)} ${change <= 0 ? 'below' : 'above'}`,
      `${average}.${kept}`,
    ],
  };
}

/** One full month's spending as the insight card draws it. */
export interface SpendingBar {
  label: string;
  spent: number;
  /** How much of it is still Unclassified. */
  unclassified: number;
  href: string | null;
  /** Its amount is written over it: the latest, the highest and the lowest. */
  isMarked: boolean;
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
  const average = sum(before.map((month) => month.spent)) / before.length;
  const top = Math.max(average, ...full.map((month) => month.spent));
  const highest = full.findIndex((month) => month.spent === Math.max(...full.map((m) => m.spent)));
  const lowest = full.findIndex((month) => month.spent === Math.min(...full.map((m) => m.spent)));
  const marked = new Set([highest, lowest, full.length - 1]);
  const shareOf = (value: number): number => (top === 0 ? 0 : value / top);
  return {
    bars: full.map((month, index) => ({
      label: month.label,
      spent: month.spent,
      unclassified: month.unclassified,
      href: month.spentHref,
      isMarked: marked.has(index),
      share: shareOf(month.spent),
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
