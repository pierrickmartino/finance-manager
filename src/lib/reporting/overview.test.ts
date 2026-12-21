import { describe, expect, it } from 'vitest';
import { barLabel, periodCount, spendingBars, spendingInsight, type MonthFlow } from './overview';

const month = (label: string, income: number, spent: number, isPartial = false): MonthFlow => ({
  key: label,
  label,
  isPartial,
  income,
  spent,
  unclassified: 0,
  spentHref: `spent:${label}`,
});

describe('spendingInsight', () => {
  it('sets the latest full month against the average of the months before, claiming no trend', () => {
    // Average of Jan and Feb: 750; Mar spent 300, 60% below. Kept: (3500 - 1800) / 3500.
    const insight = spendingInsight([
      month('Jan', 1000_00, 600_00),
      month('Feb', 1000_00, 900_00),
      month('Mar', 1500_00, 300_00),
    ]);

    expect(insight).toEqual({
      headline: 'Spending in Mar',
      detail: [
        'Mar came in ',
        '60% below',
        ' the average of the 2 months before. Over these 3 months you kept 49% of what came in.',
      ],
    });
  });

  it('says when the latest full month spent more, against the one month before it', () => {
    const insight = spendingInsight([month('Jan', 1000_00, 500_00), month('Feb', 1000_00, 750_00)]);

    expect(insight?.headline).toBe('Spending in Feb');
    expect(insight?.detail.join('')).toMatch(/^Feb came in 50% above the month before\./);
    expect(insight?.detail[1]).toBe('50% above');
  });

  it('says overspending as overspending, never as a share kept', () => {
    const insight = spendingInsight([
      month('Jan', 2500_00, 3000_00),
      month('Feb', 2500_00, 3000_00),
    ]);

    expect(insight?.detail[2]).toBe(
      ' the month before. Over these 2 months you spent 20% more than came in.',
    );
  });

  it('leaves the month still running out', () => {
    const insight = spendingInsight([
      month('Jan', 1000_00, 500_00),
      month('Feb', 1000_00, 400_00),
      month('Mar', 0, 50_00, true),
    ]);

    expect(insight?.detail.join('')).toMatch(/^Feb came in 20% below/);
  });

  it('speaks of the period its rows are', () => {
    const insight = spendingInsight(
      [month('2024', 1000_00, 500_00), month('2025', 1000_00, 750_00)],
      'year',
    );

    expect(insight?.detail.join('')).toMatch(/^2025 came in 50% above the year before\./);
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

describe('spendingBars', () => {
  /** A bar's figures, its amount written over it as the latest, the highest or the lowest. */
  const bar = (label: string, spent: number, isMarked = true) => ({
    label,
    spent,
    unclassified: 0,
    href: `spent:${label}`,
    isMarked,
  });

  it('draws each full month against the average of the ones before the latest', () => {
    const bars = spendingBars([
      month('Aug 2026', 5000, 2000),
      month('Sep 2026', 5000, 4000),
      month('Oct 2026', 5000, 1000),
      month('Nov 2026', 5000, 9000, true),
    ]);
    expect(bars).toEqual({
      bars: [
        { ...bar('Aug 2026', 2000, false), share: 0.5, isLatest: false },
        { ...bar('Sep 2026', 4000), share: 1, isLatest: false },
        { ...bar('Oct 2026', 1000), share: 0.25, isLatest: true },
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
