import type { CurrencyTotal } from '@/server/services/transactions';

/** What a row counts for in a sum: its amount, or under a Category filter its matching lines. */
interface SummedRow {
  currency: string;
  amountMinor: number;
  matchingSplitAmountMinor: number | null;
}

/**
 * The rows' sum per currency, by currency code: what the selected rows add up to, counted as
 * the list's totals count them (a split row by its lines matching the Category filter).
 */
export function rowTotals(rows: readonly SummedRow[]): CurrencyTotal[] {
  const sums = new Map<string, number>();
  for (const row of rows) {
    const amount = row.matchingSplitAmountMinor ?? row.amountMinor;
    sums.set(row.currency, (sums.get(row.currency) ?? 0) + amount);
  }
  return [...sums]
    .map(([currency, amountMinor]) => ({ currency, amountMinor }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

/** The sums in words, one per currency: "CHF -3'014.60 · EUR -413.34"; blank without one. */
export function totalsLabel(
  totals: readonly CurrencyTotal[],
  formatAmount: (minor: number, currency: string) => string,
): string {
  return totals.map(({ currency, amountMinor }) => formatAmount(amountMinor, currency)).join(' · ');
}
