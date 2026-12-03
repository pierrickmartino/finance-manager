import { intervalLabel } from '@/lib/reporting/interval-label';

/**
 * What a Payee's month charts share (the detail pane's bars, the list's sparkline): one scale
 * with money out drawn up, and the month's name with a partial one set apart.
 */

/** How far a Payee's months reach either side of zero, in minor units, both positive. */
export interface MoneyOutScale {
  /** The largest month of money out (its net, sign flipped): drawn up from zero. */
  out: number;
  /** The largest month with a positive net: drawn below zero. */
  into: number;
  /** From the one to the other: `out + into`, 0 when every month is 0. */
  span: number;
}

/** The scale spanning every month's net and zero, money out up. */
export function moneyOutScale(valuesMinor: readonly number[]): MoneyOutScale {
  const out = Math.max(0, ...valuesMinor.map((value) => -value));
  const into = Math.max(0, ...valuesMinor);
  return { out, into, span: out + into };
}

/** A month's name, a partial one set apart: "Mar 2026", "Dec 2025 (partial)", "Dec 2026 to date". */
export function monthName(month: { label: string; isPartial: boolean; isToDate: boolean }): string {
  return intervalLabel({ ...month, isRunning: month.isToDate });
}
