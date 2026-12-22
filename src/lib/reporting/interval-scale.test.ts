import { describe, expect, test } from 'vitest';
import { intervalName, intervalNoun, moneyOutScale } from './interval-scale';

describe('moneyOutScale', () => {
  test('reaches up to the largest Interval of money out and down to the largest of money in', () => {
    expect(moneyOutScale([-2000, 500, -7000, 1500])).toEqual({ out: 7000, into: 1500, span: 8500 });
  });

  test('has nothing below zero for a Payee that only costs', () => {
    expect(moneyOutScale([-300, 0, -1200])).toEqual({ out: 1200, into: 0, span: 1200 });
  });

  test('has nothing above zero for a Payee that only pays in', () => {
    expect(moneyOutScale([400, 900])).toEqual({ out: 0, into: 900, span: 900 });
  });

  test('spans nothing when every Interval is 0, or there is none', () => {
    expect(moneyOutScale([0, 0])).toEqual({ out: 0, into: 0, span: 0 });
    expect(moneyOutScale([])).toEqual({ out: 0, into: 0, span: 0 });
  });
});

describe('intervalName', () => {
  test('names a complete Interval by its label', () => {
    expect(intervalName({ label: 'Mar 2026', isPartial: false, isToDate: false })).toBe('Mar 2026');
  });

  test('sets apart a first Interval cut short by the Period', () => {
    expect(intervalName({ label: 'Dec 2025', isPartial: true, isToDate: false })).toBe(
      'Dec 2025 (partial)',
    );
  });

  test('names the current Interval "to date"', () => {
    expect(intervalName({ label: 'Q4 2026', isPartial: true, isToDate: true })).toBe(
      'Q4 2026 to date',
    );
  });
});

describe('intervalNoun', () => {
  test('reads months, quarters and years from the Intervals’ keys', () => {
    expect(intervalNoun([{ key: '2026-02' }, { key: '2026-03' }])).toBe('month');
    expect(intervalNoun([{ key: '2025-Q4' }, { key: '2026-Q1' }])).toBe('quarter');
    expect(intervalNoun([{ key: '2025' }, { key: '2026' }])).toBe('year');
  });

  test('speaks of months when there is no Interval', () => {
    expect(intervalNoun([])).toBe('month');
  });
});
