import { describe, expect, it } from 'vitest';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import type { IndicatorChange } from './indicator';
import {
  changeWords,
  inFullWords,
  reasonWords,
  referenceLine,
  referenceWords,
  valueWords,
} from './words';

const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);

const change = (over: Partial<IndicatorChange>): IndicatorChange => ({
  unit: 'chf',
  amount: 0,
  percent: null,
  direction: 'flat',
  isGood: null,
  label: 'vs 2024',
  href: null,
  confidence: { level: 'complete', reasons: [] },
  ...over,
});

describe('valueWords', () => {
  it.each([
    [{ unit: 'chf', amount: 1_234_567.4 }, "CHF 12'346"],
    [{ unit: 'chf', amount: -50_000 }, 'CHF -500'],
    [{ unit: 'percent', amount: 0 }, '0.0%'],
    [{ unit: 'percent', amount: -0.123 }, '-12.3%'],
    [{ unit: 'percentagePoints', amount: 1.5 }, '150.0 percentage points'],
    [{ unit: 'months', amount: 7.25 }, '7.3 months'],
    [{ unit: 'count', amount: 3 }, '3'],
    [{ unit: 'ratio', amount: 1.254 }, '1.25'],
    [{ unit: 'date', date: '2027-03-31' }, '31.03.2027'],
  ] as const)('writes %j as %s', (value, words) => {
    expect(valueWords(value, fmt)).toBe(words);
  });
});

describe('changeWords', () => {
  it('signs percentage points, which are no percentage', () => {
    expect(changeWords(change({ unit: 'percentagePoints', amount: -0.05 }), fmt)).toBe(
      '-5.0 percentage points',
    );
  });

  it('gives a CHF change with its percentage when it has one', () => {
    expect(changeWords(change({ amount: 10_000, percent: 0.5 }), fmt)).toBe('CHF +100 · +50.0%');
    expect(changeWords(change({ amount: 10_000 }), fmt)).toBe('CHF +100');
    expect(changeWords(change({}), fmt)).toBe('CHF 0');
  });
});

describe('referenceWords', () => {
  it('names the days an indicator reads', () => {
    const days = { from: '2025-02-20', to: '2025-05-20' };

    expect(referenceWords({ kind: 'period', ...days }, fmt)).toEqual({
      name: 'Over the Period',
      dates: '20.02.2025 – 20.05.2025',
    });
    expect(referenceWords({ kind: 'date', date: '2025-05-20' }, fmt)).toEqual({
      name: 'On 20.05.2025',
      dates: '20.05.2025',
    });
    expect(
      referenceWords({ kind: 'stretch', label: 'Last 12 complete months', ...days }, fmt).name,
    ).toBe('Last 12 complete months');
  });
});

describe('reasonWords', () => {
  it('ends on its figure when it has one', () => {
    const value = { unit: 'chf', amount: 120_000 } as const;

    expect(reasonWords({ text: 'Unclassified money is above 1%', value }, fmt)).toBe(
      `Unclassified money is above 1%: ${valueWords(value, fmt)}.`,
    );
    expect(reasonWords({ text: 'UBS has no Import yet.' }, fmt)).toBe('UBS has no Import yet.');
  });
});

describe('inFullWords', () => {
  it('gives a CHF figure with the cents it is rounded from', () => {
    expect(inFullWords({ unit: 'chf', amount: 1_234_567.4 }, fmt)).toBe("CHF 12'345.67");
    expect(inFullWords({ unit: 'chf', amount: 50_049 }, fmt, { hasPlus: true })).toBe(
      'CHF +500.49',
    );
  });

  it('has nothing to add to another unit', () => {
    expect(inFullWords({ unit: 'percent', amount: 0.123 }, fmt)).toBeUndefined();
    expect(inFullWords({ unit: 'date', date: '2025-05-20' }, fmt)).toBeUndefined();
  });
});

describe('referenceLine', () => {
  it('names the Period and a stretch with their dates, a day once', () => {
    const dates = { from: '2025-02-20', to: '2025-05-20' };
    expect(referenceLine({ kind: 'period', ...dates }, fmt)).toBe(
      'Over the Period, 20.02.2025 – 20.05.2025',
    );
    expect(referenceLine({ kind: 'stretch', label: 'Last 12 months', ...dates }, fmt)).toBe(
      'Last 12 months, 20.02.2025 – 20.05.2025',
    );
    expect(referenceLine({ kind: 'date', date: '2025-05-20' }, fmt)).toBe('On 20.05.2025');
  });
});
