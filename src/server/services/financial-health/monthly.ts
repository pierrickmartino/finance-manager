import { analyticsDrillUrl } from '@/lib/analytics/links';
import type { IndicatorReference } from '@/lib/financial-health/indicator';
import type { MonthlyAmount } from '@/lib/financial-health/monthly';
import { plural } from '@/lib/reporting/drill-summary';
import { byGroupType } from '../analytics/by-group-type';
import { cellOf } from '../analytics/figures';
import { type FlowFigureId, type FlowFigures, flowFigures } from '../analytics/flow-figures';
import { type AnalyticsReading, isIncomplete, readingOf } from '../analytics/reading';
import type { ServiceContext } from '../context';
import { runReportQuery } from '../reporting';
import type { AxisSelector } from '../reporting/cell-ref';
import { type DateSpan, periodSpan } from '../reporting/periods';
import { MONTHLY_FIGURES } from './thresholds';

/**
 * Income, Expense and Profit in every calendar month of the Period, whatever Interval its length
 * gives: what Financial health's monthly figures and its per-month charts read. Months are booked
 * as the Profit and loss books them, so they add up to it. Only complete months count in a figure:
 * the first is partial when the Period starts after its 1st, and this month always runs to date.
 */

/** One calendar month of the Period, in CHF minor units; all zero when nothing was booked. */
export interface HealthMonth extends FlowFigures {
  /** `2025-03`. */
  key: string;
  /** `Mar 2025`. */
  label: string;
  /** Cut short by the Period, or still running: in no monthly figure. */
  isPartial: boolean;
  /** This month, still running. */
  isToDate: boolean;
}

export interface MonthlyFigures {
  /** Every month of the Period, oldest first, partial ones included. */
  months: readonly HealthMonth[];
  /** The complete ones, a month with nothing booked included. */
  complete: readonly HealthMonth[];
  /** The complete months' sums; all zero without one. */
  totals: FlowFigures;
  /** The days the monthly figures read: the complete months', or the Period's without one. */
  dates: DateSpan;
  /** How a monthly figure names those days. */
  reference: IndicatorReference;
  /** Why there is no monthly figure: too few complete months. Null when there are enough. */
  tooFew: string | null;
  /** A figure's Transactions over the complete months, leading back to the page. */
  totalHref: (figure: FlowFigureId) => string;
  /** A figure month by month, partial months included, for `MonthlyChart` to draw. */
  amounts: (figure: FlowFigureId) => MonthlyAmount[];
}

/** Each figure's rows in the report by Category group type. */
const SELECTORS: Record<FlowFigureId, AxisSelector> = {
  income: 'income',
  expense: 'expense',
  profit: { except: ['capital', null] },
};

const NOTHING: FlowFigures = { income: 0, expense: 0, profit: 0 };

const add = (a: FlowFigures, b: FlowFigures): FlowFigures => ({
  income: a.income + b.income,
  expense: a.expense + b.expense,
  profit: a.profit + b.profit,
});

function tooFewMonths(count: number): string | null {
  const { minCompleteMonths } = MONTHLY_FIGURES;
  if (count >= minCompleteMonths) return null;
  return `It needs at least ${minCompleteMonths} complete months in the Period: there ${count === 1 ? 'is' : 'are'} ${count}.`;
}

/** From the first month's first day to the last one's last; null without one. */
function datesOf(months: readonly HealthMonth[]): DateSpan | null {
  const [first] = months;
  const last = months.at(-1);
  if (!first || !last) return null;
  return { from: periodSpan(first.key, 'month').from, to: periodSpan(last.key, 'month').to };
}

export async function loadMonthly(
  ctx: ServiceContext,
  { period, page, from, to }: AnalyticsReading,
): Promise<MonthlyFigures> {
  // `from` is cut to the data already, so it stands for the first Transaction too.
  const { intervals, range } = readingOf(period, to, from, 'month');
  const report = await runReportQuery(ctx, byGroupType(range, 'month'));
  const cell = cellOf(report);
  const months = intervals.map((interval): HealthMonth => {
    const { key, label, isToDate } = interval;
    const booked = (type: 'income' | 'expense') => cell(type, key) ?? 0;
    return {
      ...flowFigures(booked('income'), booked('expense')),
      key,
      label,
      isToDate,
      isPartial: isIncomplete(interval),
    };
  });
  const complete = months.filter(({ isPartial }) => !isPartial);
  const count = complete.length;
  const dates = datesOf(complete) ?? { from, to };
  const completeQuery = { ...report.query, dateRange: { kind: 'fixed' as const, ...dates } };
  return {
    months,
    complete,
    totals: complete.reduce(add, NOTHING),
    dates,
    reference:
      count === 0
        ? { kind: 'period', ...dates }
        : { kind: 'stretch', label: `Over ${plural(count, 'complete month')}`, ...dates },
    tooFew: tooFewMonths(count),
    totalHref: (figure) => analyticsDrillUrl(page, completeQuery, { row: SELECTORS[figure] }),
    amounts: (figure) =>
      months.map((month) => ({
        key: month.key,
        label: month.label,
        isPartial: month.isPartial,
        isToDate: month.isToDate,
        amount: month[figure],
        href: analyticsDrillUrl(page, report.query, {
          row: SELECTORS[figure],
          column: month.key,
        }),
      })),
  };
}
