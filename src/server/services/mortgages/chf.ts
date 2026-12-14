import type { RateTable } from '../fx';

/** The sum of the values; null as soon as one is unknown. */
export function sumOrNull(values: readonly (number | null)[]): number | null {
  return values.reduce<number | null>(
    (total, value) => (total === null || value === null ? null : total + value),
    0,
  );
}

/**
 * A balance in CHF at `date`'s rate; null when no rate is known by then. A zero balance (repaid,
 * or not yet opened) is zero in any Currency: it needs no rate.
 */
export function balanceInChf(
  rates: RateTable,
  balanceMinor: number,
  currency: string,
  date: string,
): number | null {
  if (balanceMinor === 0) return 0;
  return rates.toChf(balanceMinor, currency, date)?.amountMinor ?? null;
}
