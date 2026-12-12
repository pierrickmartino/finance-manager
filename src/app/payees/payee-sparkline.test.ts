import { describe, expect, test } from 'vitest';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import { payeeSparkline, payeeSparklineText } from './payee-sparkline';

describe('payeeSparklineText', () => {
  const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);

  test('says each interval’s amount in CHF, the partial intervals set apart', () => {
    const text = payeeSparklineText(
      [
        { label: 'Dec 2025', valueMinor: -1899, isPartial: true, isToDate: false },
        { label: 'Jan 2026', valueMinor: 0, isPartial: false, isToDate: false },
        { label: 'Feb 2026', valueMinor: -2099, isPartial: true, isToDate: true },
      ],
      fmt,
    );
    expect(text).toBe(
      'By interval: Dec 2025 (partial) CHF -18.99, Jan 2026 CHF 0.00, Feb 2026 to date CHF -20.99',
    );
  });
});

/** A complete interval's net, in CHF minor units. */
const interval = (valueMinor: number) => ({ valueMinor, isPartial: false, isToDate: false });

describe('payeeSparkline', () => {
  test('draws money out upward, its largest interval at the top and zero at the foot', () => {
    const shape = payeeSparkline([interval(-1000), interval(-500), interval(0)]);
    expect(shape?.spots).toEqual([
      { x: 0, y: 10 },
      { x: 50, y: 50 },
      { x: 100, y: 90 },
    ]);
    expect(shape?.zeroY).toBe(90);
  });

  test('scales each Payee to its own largest interval, whatever its size', () => {
    const small = payeeSparkline([interval(-10), interval(-5), interval(0)]);
    expect(small?.spots.map((spot) => spot.y)).toEqual([10, 50, 90]);
  });

  test('plots a mixed Payee’s net per interval, money in below the zero line', () => {
    // 300 out at the top, 100 in at the foot: zero three quarters of the way down.
    const shape = payeeSparkline([interval(-300), interval(100), interval(0)]);
    expect(shape?.spots.map((spot) => spot.y)).toEqual([10, 90, 70]);
    expect(shape?.zeroY).toBe(70);
  });

  test('draws intervals that all net to zero flat on the zero line at the foot', () => {
    const shape = payeeSparkline([interval(0), interval(0)]);
    expect(shape?.spots.map((spot) => spot.y)).toEqual([90, 90]);
    expect(shape?.zeroY).toBe(90);
  });

  test('sets the interval to date apart: a dashed last segment to a hollow last point', () => {
    const shape = payeeSparkline([
      interval(-1000),
      interval(-500),
      { valueMinor: 0, isPartial: true, isToDate: true },
    ]);
    expect(shape?.solid).toBe('M0,10 L50,50');
    expect(shape?.partial).toBe('M50,50 L100,90');
    expect(shape?.last).toEqual({ x: 100, y: 90, isToDate: true });
  });

  test('dashes a first Interval cut short by the Period as well', () => {
    const shape = payeeSparkline([
      { valueMinor: -1000, isPartial: true, isToDate: false },
      interval(-500),
      interval(-500),
      { valueMinor: 0, isPartial: true, isToDate: true },
    ]);
    expect(shape?.solid).toBe('M33.333333333333336,50 L66.66666666666667,50');
    expect(shape?.partial).toBe('M0,10 L33.333333333333336,50 M66.66666666666667,50 L100,90');
  });

  test('draws complete intervals solid, the last point filled', () => {
    const shape = payeeSparkline([interval(-1000), interval(0)]);
    expect(shape?.solid).toBe('M0,10 L100,90');
    expect(shape?.partial).toBeNull();
    expect(shape?.last.isToDate).toBe(false);
  });

  test('draws nothing from fewer than two intervals', () => {
    expect(payeeSparkline([interval(-100)])).toBeNull();
    expect(payeeSparkline([])).toBeNull();
  });
});
