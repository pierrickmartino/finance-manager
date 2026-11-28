/**
 * What a trend bar's plate says (docs/design-system.md, "Charts"): the Interval's full name and
 * its signed value in the Base currency, nothing else (no delta, no average). Amounts are minor
 * units.
 */

/** A trend bar's Interval, as the plate reads it. */
export interface TrendBar {
  /** The row's period key (`2026-03`, `2026-Q2`, `2026`, `2026-03-14`); null for no key. */
  key: string | null;
  /** The row's short label ("Mar 2026"), said as is when the key is not a period's. */
  label: string;
  /** Cut short at the Period's start, or still running. */
  isPartial: boolean;
  /** Still running: its range reaches today. */
  isRunning: boolean;
  value: number;
}

export interface TrendBarPlate {
  /** "March 2026", "Q2 2026", with "to date" (running) or "(partial)" (cut short). */
  heading: string;
  /** The value, signed, as `money` formats it. */
  value: string;
}

const MONTHS_IN_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const PERIOD_KEY = /^(\d{4})(?:-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?|-Q([1-4]))?$/;

/** A period key's name in full ("March 2026", "4 March 2026", "Q2 2026", "2026"), or null. */
function periodInFull(key: string | null): string | null {
  const match = key === null ? null : PERIOD_KEY.exec(key);
  if (!match) return null;
  const [, year, month, day, quarter] = match;
  const monthName = month ? MONTHS_IN_FULL[Number(month) - 1] : undefined;
  if (day) return `${Number(day)} ${monthName} ${year}`;
  if (monthName) return `${monthName} ${year}`;
  if (quarter) return `Q${quarter} ${year}`;
  return year ?? null;
}

const partialSuffix = (bar: TrendBar): string => {
  if (!bar.isPartial) return '';
  return bar.isRunning ? ' to date' : ' (partial)';
};

export function trendBarPlate(bar: TrendBar, money: (minor: number) => string): TrendBarPlate {
  const name = periodInFull(bar.key) ?? bar.label;
  return { heading: `${name}${partialSuffix(bar)}`, value: money(bar.value) };
}
