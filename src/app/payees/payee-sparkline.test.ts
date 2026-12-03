import { describe, expect, test } from 'vitest';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import { payeeSparkline, payeeSparklineText } from './payee-sparkline';

describe('payeeSparklineText', () => {
  const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);

  test('says each month’s amount in CHF, the partial months set apart', () => {
    const text = payeeSparklineText(
      [
        { label: 'Dec 2025', valueMinor: -1899, isPartial: true, isToDate: false },
        { label: 'Jan 2026', valueMinor: 0, isPartial: false, isToDate: false },
        { label: 'Feb 2026', valueMinor: -2099, isPartial: true, isToDate: true },
      ],
      fmt,
    );
    expect(text).toBe(
      'By month: Dec 2025 (partial) CHF -18.99, Jan 2026 CHF 0.00, Feb 2026 to date CHF -20.99',
    );
  });
});

/** A complete month's net, in CHF minor units. */
const month = (valueMinor: number) => ({ valueMinor, isPartial: false, isToDate: false });

describe('payeeSparkline', () => {
  test('draws money out upward, its largest month at the top and zero at the foot', () => {
    const shape = payeeSparkline([month(-1000), month(-500), month(0)]);
    expect(shape?.spots).toEqual([
      { x: 0, y: 10 },
      { x: 50, y: 50 },
      { x: 100, y: 90 },
    ]);
    expect(shape?.zeroY).toBe(90);
  });

  test('scales each Payee to its own largest month, whatever its size', () => {
    const small = payeeSparkline([month(-10), month(-5), month(0)]);
    expect(small?.spots.map((spot) => spot.y)).toEqual([10, 50, 90]);
  });

  test('plots a mixed Payee’s net per month, money in below the zero line', () => {
    // 300 out at the top, 100 in at the foot: zero three quarters of the way down.
    const shape = payeeSparkline([month(-300), month(100), month(0)]);
    expect(shape?.spots.map((spot) => spot.y)).toEqual([10, 90, 70]);
    expect(shape?.zeroY).toBe(70);
  });

  test('draws months that all net to zero flat on the zero line at the foot', () => {
    const shape = payeeSparkline([month(0), month(0)]);
    expect(shape?.spots.map((spot) => spot.y)).toEqual([90, 90]);
    expect(shape?.zeroY).toBe(90);
  });

  test('sets the month to date apart: a dashed last segment to a hollow last point', () => {
    const shape = payeeSparkline([
      month(-1000),
      month(-500),
      { valueMinor: 0, isPartial: true, isToDate: true },
    ]);
    expect(shape?.solid).toBe('M0,10 L50,50');
    expect(shape?.partial).toBe('M50,50 L100,90');
    expect(shape?.last).toEqual({ x: 100, y: 90, isToDate: true });
  });

  test('dashes a first month cut short by the window as well', () => {
    const shape = payeeSparkline([
      { valueMinor: -1000, isPartial: true, isToDate: false },
      month(-500),
      month(-500),
      { valueMinor: 0, isPartial: true, isToDate: true },
    ]);
    expect(shape?.solid).toBe('M33.333333333333336,50 L66.66666666666667,50');
    expect(shape?.partial).toBe('M0,10 L33.333333333333336,50 M66.66666666666667,50 L100,90');
  });

  test('draws complete months solid, the last point filled', () => {
    const shape = payeeSparkline([month(-1000), month(0)]);
    expect(shape?.solid).toBe('M0,10 L100,90');
    expect(shape?.partial).toBeNull();
    expect(shape?.last.isToDate).toBe(false);
  });

  test('draws nothing from fewer than two months', () => {
    expect(payeeSparkline([month(-100)])).toBeNull();
    expect(payeeSparkline([])).toBeNull();
  });
});
