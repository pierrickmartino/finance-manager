import type { TimeAxis } from '@/server/services/reporting/query';
import type { MonthFlow } from './card';

/**
 * The latest month's insight on Analytics (GLOSSARY: Analytics), worked out from a Card's
 * figures. Amounts in minor units.
 */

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
 * before it, and the share of income kept over them all. Null without two full months. Its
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
  const kept = income === 0 ? 0 : (income - sum(full.map((month) => month.expense))) / income;
  const isEasing = change <= 0;
  return {
    headline: isEasing ? 'Spending is easing.' : 'Spending is running high.',
    detail: [
      `${latest.label} came in `,
      `${percent(change)} ${isEasing ? 'below' : 'above'}`,
      ` your ${ADJECTIVES[period]} average, and you kept ${percent(kept)} of everything that came in.`,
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

/** How many of `ticks` a share lights: in proportion, at least one for any share above zero. */
export function litTicks(share: number, ticks: number): number {
  if (share <= 0) return 0;
  return Math.min(ticks, Math.max(1, Math.round(share * ticks)));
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
