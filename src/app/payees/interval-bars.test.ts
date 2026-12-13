import { describe, expect, test } from 'vitest';
import type { PayeeTotalInterval } from '@/server/services/payees';
import { isIntervalLabelled, payeeIntervalBars, payeeTransactionsHref } from './interval-bars';

function interval(key: string, valueMinor: number, extra: Partial<PayeeTotalInterval> = {}) {
  const [year, m] = key.split('-');
  return {
    key,
    label: `${key} label`,
    from: `${year}-${m}-01`,
    to: `${year}-${m}-28`,
    valueMinor,
    isPartial: false,
    isToDate: false,
    ...extra,
  } satisfies PayeeTotalInterval;
}

describe('payeeTransactionsHref', () => {
  test('opens the Transactions list filtered to the Payee and an Interval', () => {
    expect(payeeTransactionsHref('p1', interval('2026-03', -2099, { to: '2026-03-31' }))).toBe(
      '/transactions?from=2026-03-01&to=2026-03-31&payeeId=p1',
    );
  });

  test('opens every Transaction of the Payee without days', () => {
    expect(payeeTransactionsHref('p1')).toBe('/transactions?payeeId=p1');
  });

  test('keeps an Interval clipped to the Period to its days in the Period', () => {
    const toDate = interval('2026-12', -500, {
      from: '2026-12-01',
      to: '2026-12-03',
      isPartial: true,
      isToDate: true,
    });
    expect(payeeTransactionsHref('p1', toDate)).toBe(
      '/transactions?from=2026-12-01&to=2026-12-03&payeeId=p1',
    );
  });
});

describe('payeeIntervalBars', () => {
  test('draws money out above the zero line, scaled to the largest interval', () => {
    const { zeroTop, bars } = payeeIntervalBars('p1', [
      interval('2026-01', -1000),
      interval('2026-02', -500),
    ]);
    expect(zeroTop).toBe(100);
    expect(bars.map(({ top, height, isAboveZero }) => ({ top, height, isAboveZero }))).toEqual([
      { top: 0, height: 100, isAboveZero: true },
      { top: 50, height: 50, isAboveZero: true },
    ]);
  });

  test('names the largest Interval of money out as what the plot’s top stands for', () => {
    const { topMinor } = payeeIntervalBars('p1', [
      interval('2026-01', -750),
      interval('2026-02', 250),
    ]);
    expect(topMinor).toBe(750);
  });

  test('draws an Interval with a positive net below the zero line', () => {
    const { zeroTop, bars } = payeeIntervalBars('p1', [
      interval('2026-01', -750),
      interval('2026-02', 250),
    ]);
    expect(zeroTop).toBe(75);
    expect(bars[1]).toMatchObject({ top: 75, height: 25, isAboveZero: false, valueMinor: 250 });
  });

  test('draws nothing for an empty Interval, and only a zero line for an all-zero Period', () => {
    const { zeroTop, bars } = payeeIntervalBars('p1', [
      interval('2026-01', 0),
      interval('2026-02', 0),
    ]);
    expect(zeroTop).toBe(100);
    expect(bars.map((bar) => bar.height)).toEqual([0, 0]);
  });

  test('sets the "to date" interval apart, and names each Interval', () => {
    const { bars } = payeeIntervalBars('p1', [
      interval('2025-12', -100, { label: 'Dec 2025', isPartial: true }),
      interval('2026-01', -100, { label: 'Jan 2026' }),
      interval('2026-02', -100, { label: 'Feb 2026', isPartial: true, isToDate: true }),
    ]);
    expect(bars.map(({ name, isPartial }) => ({ name, isPartial }))).toEqual([
      { name: 'Dec 2025 (partial)', isPartial: true },
      { name: 'Jan 2026', isPartial: false },
      { name: 'Feb 2026 to date', isPartial: true },
    ]);
  });

  test('links each bar to its interval’s Transactions', () => {
    const { bars } = payeeIntervalBars('p1', [interval('2026-01', -100)]);
    expect(bars[0]!.href).toBe('/transactions?from=2026-01-01&to=2026-01-28&payeeId=p1');
  });
});

describe('isIntervalLabelled', () => {
  test('labels every other month of a 13-month Period, counting back from the latest', () => {
    const labelled = Array.from({ length: 13 }, (_, i) => isIntervalLabelled(i, 13));
    expect(labelled.filter(Boolean)).toHaveLength(7);
    expect(labelled[12]).toBe(true);
    expect(labelled[11]).toBe(false);
    expect(labelled[0]).toBe(true);
  });

  test('labels every Interval when few enough fit: the quarters of two years', () => {
    expect(Array.from({ length: 8 }, (_, i) => isIntervalLabelled(i, 8))).toEqual(
      Array(8).fill(true),
    );
  });
});
