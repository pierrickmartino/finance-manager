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

/** A Payee's Interval as a chart names it. */
export interface NamedInterval {
  /** The Interval's key: `2025-03`, `2025-Q1` or `2025`. */
  key: string;
  /** `Mar 2025`, `Q1 2025` or `2025`. */
  label: string;
  /** Cut short by the Period, or still running. */
  isPartial: boolean;
  /** The current Interval, still running: shown "to date". */
  isToDate: boolean;
}

/** An Interval's name, a partial one set apart: "Mar 2026", "Dec 2025 (partial)", "Dec 2026 to date". */
export function intervalName(interval: Omit<NamedInterval, 'key'>): string {
  return intervalLabel({ ...interval, isRunning: interval.isToDate });
}

/** What a Payee's Intervals are, read from their keys: "month", "quarter" or "year". */
export function intervalNoun(intervals: readonly Pick<NamedInterval, 'key'>[]): string {
  // periodWords reads the keys alone; a row's label is only filled in.
  const rows = intervals.map(({ key }) => ({ key, label: key, isPartial: false }));
  return periodWords({ rows }).noun;
}
