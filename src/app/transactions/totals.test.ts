import { describe, expect, test } from 'vitest';
import { rowTotals, totalsLabel } from './totals';

const row = (
  currency: string,
  amountMinor: number,
  matchingSplitAmountMinor: number | null = null,
) => ({
  currency,
  amountMinor,
  matchingSplitAmountMinor,
});

describe('rowTotals', () => {
  test('sums the rows per currency, by currency code', () => {
    expect(rowTotals([row('EUR', -2280), row('CHF', -5685), row('CHF', 650000)])).toEqual([
      { currency: 'CHF', amountMinor: 644315 },
      { currency: 'EUR', amountMinor: -2280 },
    ]);
  });

  test("counts a split row by its lines matching the list's Category, as the row shows", () => {
    expect(rowTotals([row('CHF', -10000, -6000), row('CHF', -4590)])).toEqual([
      { currency: 'CHF', amountMinor: -10590 },
    ]);
  });

  test('is empty for no rows', () => {
    expect(rowTotals([])).toEqual([]);
  });
});

describe('totalsLabel', () => {
  const format = (minor: number, currency: string) => `${currency} ${(minor / 100).toFixed(2)}`;

  test('names each currency’s sum, joined', () => {
    expect(
      totalsLabel(
        [
          { currency: 'CHF', amountMinor: -301460 },
          { currency: 'EUR', amountMinor: -41334 },
        ],
        format,
      ),
    ).toBe('CHF -3014.60 · EUR -413.34');
  });

  test('is blank without a sum', () => {
    expect(totalsLabel([], format)).toBe('');
  });
});
