import { describe, expect, it } from 'vitest';
import type { MonthFlow } from './card';
import { barLabel, litTicks, periodCount, spendingBars, spendingInsight } from './overview';

const month = (label: string, income: number, expense: number, isPartial = false): MonthFlow => ({
  label,
  isPartial,
  income,
  expense,
  net: income - expense,
});

describe('spendingInsight', () => {
  it('says spending is easing when the latest full month spent less than the months before', () => {
    // Average of Jan and Feb: 750; Mar spent 300, 60% below. Kept: (3500 - 1800) / 3500.
    const insight = spendingInsight([
      month('Jan', 1000_00, 600_00),
      month('Feb', 1000_00, 900_00),
      month('Mar', 1500_00, 300_00),
    ]);

    expect(insight).toEqual({
      headline: 'Spending is easing.',
      detail: [
        'Mar came in ',
        '60% below',
        ' your monthly average, and you kept 49% of everything that came in.',
      ],
    });
  });

  it('says spending is running high when the latest full month spent more', () => {
    const insight = spendingInsight([month('Jan', 1000_00, 500_00), month('Feb', 1000_00, 750_00)]);

    expect(insight?.headline).toBe('Spending is running high.');
    expect(insight?.detail.join('')).toMatch(/^Feb came in 50% above your monthly average/);
    expect(insight?.detail[1]).toBe('50% above');
  });

  it('leaves the month still running out', () => {
    const insight = spendingInsight([
      month('Jan', 1000_00, 500_00),
      month('Feb', 1000_00, 400_00),
      month('Mar', 0, 50_00, true),
    ]);

    expect(insight?.detail.join('')).toMatch(/^Feb came in 20% below/);
  });

  it('compares yearly rows with the yearly average', () => {
    const insight = spendingInsight(
      [month('2024', 1000_00, 500_00), month('2025', 1000_00, 750_00)],
      'year',
    );

    expect(insight?.detail.join('')).toMatch(/^2025 came in 50% above your yearly average/);
  });

  it('is null with fewer than two full months to compare', () => {
    expect(spendingInsight([month('Jan', 1000_00, 500_00), month('Feb', 0, 0, true)])).toBeNull();
  });
});

describe('periodCount', () => {
  it('counts the periods in their own unit', () => {
    expect(periodCount(3, 'month')).toBe('3 months');
    expect(periodCount(2, 'year')).toBe('2 years');
    expect(periodCount(1, 'quarter')).toBe('1 quarter');
  });
});

describe('litTicks', () => {
  it('lights ticks in proportion to the share, at least one for any share', () => {
    expect(litTicks(0.5, 12)).toBe(6);
    expect(litTicks(0.01, 12)).toBe(1);
    expect(litTicks(1, 12)).toBe(12);
  });

  it('lights none for nothing and never more than all', () => {
    expect(litTicks(0, 12)).toBe(0);
    expect(litTicks(1.4, 12)).toBe(12);
  });
});

describe('spendingBars', () => {
  it('draws each full month against the average of the ones before the latest', () => {
    const bars = spendingBars([
      month('Aug 2026', 5000, 2000),
      month('Sep 2026', 5000, 4000),
      month('Oct 2026', 5000, 1000),
      month('Nov 2026', 5000, 9000, true),
    ]);
    expect(bars).toEqual({
      bars: [
        { label: 'Aug 2026', expense: 2000, share: 0.5, isLatest: false },
        { label: 'Sep 2026', expense: 4000, share: 1, isLatest: false },
        { label: 'Oct 2026', expense: 1000, share: 0.25, isLatest: true },
      ],
      average: 3000,
      averageShare: 0.75,
    });
  });

  it('is null without two full months to compare', () => {
    expect(spendingBars([month('Oct 2026', 5000, 1000), month('Nov 2026', 0, 0, true)])).toBe(null);
  });

  it('draws nothing tall when nothing was spent', () => {
    const bars = spendingBars([month('Sep 2026', 5000, 0), month('Oct 2026', 5000, 0)]);
    expect(bars?.bars.map((bar) => bar.share)).toEqual([0, 0]);
    expect(bars?.averageShare).toBe(0);
  });
});

describe('barLabel', () => {
  it('shortens a month to its first three letters', () => {
    expect(barLabel('October 2026', 'month')).toBe('Oct');
  });

  it('keeps a quarter as its quarter number', () => {
    expect(barLabel('Q3 2025', 'quarter')).toBe('Q3');
  });

  it('keeps a year whole', () => {
    expect(barLabel('2025', 'year')).toBe('2025');
  });
});
