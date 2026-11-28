import { formatPeriod, isPeriodKey } from '@/lib/format';
import { intervalLabel } from './interval-label';
import type { TrendBarPeriod } from './period-values';

/**
 * What a trend bar's plate says (docs/design-system.md, "Charts"): the Interval's full name and
 * its signed value in the Base currency, nothing else (no delta, no average). Amounts are minor
 * units.
 */

/** A trend bar as its plate reads it: all but where it drills down to. */
export type TrendBar = Omit<TrendBarPeriod, 'href'>;

export interface TrendBarPlate {
  /** "March 2026", "Q2 2026", with "to date" (running) or "(partial)" (cut short). */
  heading: string;
  /** The value, signed, as `money` formats it. */
  value: string;
}

export function trendBarPlate(bar: TrendBar, money: (minor: number) => string): TrendBarPlate {
  // A period's name in full; any other row's label as it is.
  const label =
    bar.key !== null && isPeriodKey(bar.key)
      ? formatPeriod(bar.key, { isInFull: true })
      : bar.label;
  return { heading: intervalLabel({ ...bar, label }), value: money(bar.value) };
}
