import { intervalLabel } from '@/lib/reporting/interval-label';
import { periodWords } from '@/lib/reporting/period-words';

/**
 * What a Payee's Interval charts share (the detail pane's bars, the list's sparkline): one scale
 * with money out drawn up, and the Interval's name with a partial one set apart.
 */

/** How far a Payee's Intervals reach either side of zero, in minor units, both positive. */
export interface MoneyOutScale {
  /** The largest Interval of money out (its net, sign flipped): drawn up from zero. */
  out: number;
  /** The largest Interval with a positive net: drawn below zero. */
  into: number;
  /** From the one to the other: `out + into`, 0 when every Interval is 0. */
  span: number;
}

/** The scale spanning every Interval's net and zero, money out up. */
export function moneyOutScale(valuesMinor: readonly number[]): MoneyOutScale {
  const out = Math.max(0, ...valuesMinor.map((value) => -value));
  const into = Math.max(0, ...valuesMinor);
  return { out, into, span: out + into };
}

/** An Interval's name, a partial one set apart: "Mar 2026", "Dec 2025 (partial)", "Dec 2026 to date". */
export function intervalName(interval: {
  label: string;
  isPartial: boolean;
  isToDate: boolean;
}): string {
  return intervalLabel({ ...interval, isRunning: interval.isToDate });
}

/** What a Payee's Intervals are, read from their keys: "month", "quarter" or "year". */
export function intervalNoun(intervals: readonly { key: string; label: string }[]): string {
  const rows = intervals.map(({ key, label }) => ({ key, label, isPartial: false }));
  return periodWords({ rows }).noun;
}
