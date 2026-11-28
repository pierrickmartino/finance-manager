import { describe, expect, it } from 'vitest';
import { formatAmount } from '@/lib/format';
import { trendBarPlate, type TrendBar } from './trend-bar-plate';

const money = (minor: number) =>
  formatAmount(minor, 'apostrophe', { currency: 'CHF', isWhole: true });

/** A complete Interval's bar, unless the overrides say otherwise. */
const bar = (overrides: Partial<TrendBar>): TrendBar => ({
  key: '2026-03',
  label: 'Mar 2026',
  isPartial: false,
  isRunning: false,
  value: 1234_00,
  ...overrides,
});

describe("what a trend bar's plate says", () => {
  it('names a month in full', () => {
    expect(trendBarPlate(bar({ key: '2026-03', label: 'Mar 2026' }), money).heading).toBe(
      'March 2026',
    );
  });

  it('names a quarter, a year and a day in full', () => {
    expect(trendBarPlate(bar({ key: '2026-Q2', label: 'Q2 2026' }), money).heading).toBe('Q2 2026');
    expect(trendBarPlate(bar({ key: '2025', label: '2025' }), money).heading).toBe('2025');
    expect(trendBarPlate(bar({ key: '2026-09-04', label: '4 Sep 2026' }), money).heading).toBe(
      '4 September 2026',
    );
  });

  it('says "to date" for the running Interval', () => {
    const plate = trendBarPlate(
      bar({ key: '2026-11', label: 'Nov 2026', isPartial: true, isRunning: true }),
      money,
    );

    expect(plate.heading).toBe('November 2026 to date');
  });

  it('says "(partial)" for an Interval cut short at the Period\'s start', () => {
    const plate = trendBarPlate(
      bar({ key: '2026-Q1', label: 'Q1 2026', isPartial: true, isRunning: false }),
      money,
    );

    expect(plate.heading).toBe('Q1 2026 (partial)');
  });

  it("keeps a row's label when it has no period key", () => {
    expect(trendBarPlate(bar({ key: null, label: 'None' }), money).heading).toBe('None');
    expect(trendBarPlate(bar({ key: 'a1b2c3', label: 'Groceries' }), money).heading).toBe(
      'Groceries',
    );
  });

  it('gives the value in the Base currency, a negative one signed', () => {
    expect(trendBarPlate(bar({ value: 1234_00 }), money).value).toBe("CHF 1'234");
    expect(trendBarPlate(bar({ value: -560_00 }), money).value).toBe('CHF -560');
  });
});
