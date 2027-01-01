import { describe, expect, it } from 'vitest';
import { presetPeriod, periodStart, type Period } from '@/lib/analytics/period';
import { addDays } from '@/lib/dates';
import { comparisonPeriod } from './comparison-period';

/** The Comparison period of a Period (GLOSSARY; spec #204, ticket #235). */

/** The Comparison period of a Period read from its own start to `today`. */
const comparedOn = (period: Period, today: string) =>
  comparisonPeriod(period, { from: periodStart(period, today), to: today });

describe('comparisonPeriod', () => {
  it('compares Year to date with the same dates last year', () => {
    expect(comparedOn(presetPeriod('year-to-date'), '2026-11-22')).toEqual({
      from: '2025-01-01',
      to: '2025-11-22',
    });
  });

  it('compares Year to date on 29 February up to 28 February last year', () => {
    expect(comparedOn(presetPeriod('year-to-date'), '2024-02-29')).toEqual({
      from: '2023-01-01',
      to: '2023-02-28',
    });
  });

  it('compares Since last year on 1 January with as many days just before it', () => {
    // 1 Jan 2026 – 1 Jan 2027: 366 days, so 31 Dec 2024 – 31 Dec 2025.
    expect(comparedOn(presetPeriod('this-year-and-last-1'), '2027-01-01')).toEqual({
      from: '2024-12-31',
      to: '2025-12-31',
    });
  });

  it('compares Since last year in mid-year with as many days just before it', () => {
    // 1 Jan 2026 – 30 Jun 2027: 546 days, so 4 Jul 2024 – 31 Dec 2025.
    expect(comparedOn(presetPeriod('this-year-and-last-1'), '2027-06-30')).toEqual({
      from: '2024-07-04',
      to: '2025-12-31',
    });
  });

  it.each(['this-year-and-last-2', 'this-year-and-last-3', 'this-year-and-last-4'] as const)(
    'compares %s with a stretch ending the day before it starts',
    (preset) => {
      const period = presetPeriod(preset);
      const dayBefore = addDays(periodStart(period, '2026-11-22'), -1);
      expect(comparedOn(period, '2026-11-22').to).toBe(dayBefore);
    },
  );

  it('compares Last 12 months with the 365 days before it', () => {
    // 23 Nov 2025 – 22 Nov 2026.
    expect(comparedOn(presetPeriod('rolling-12-months'), '2026-11-22')).toEqual({
      from: '2024-11-23',
      to: '2025-11-22',
    });
  });

  it('compares Last 24 months with as many days just before it', () => {
    // 23 Nov 2024 – 22 Nov 2026: 730 days, so 24 Nov 2022 – 22 Nov 2024 (2024 is a leap year).
    expect(comparedOn(presetPeriod('rolling-24-months'), '2026-11-22')).toEqual({
      from: '2022-11-24',
      to: '2024-11-22',
    });
  });

  it('compares All time from the first Transaction with as many days just before it', () => {
    // 1–22 November: 22 days, so 10–31 October.
    expect(
      comparisonPeriod(presetPeriod('all-time'), { from: '2026-11-01', to: '2026-11-22' }),
    ).toEqual({ from: '2026-10-10', to: '2026-10-31' });
  });

  it('compares a custom Period with as many days just before its start', () => {
    // 1–22 November: 22 days, so 10–31 October.
    expect(comparedOn({ kind: 'custom', from: '2026-11-01' }, '2026-11-22')).toEqual({
      from: '2026-10-10',
      to: '2026-10-31',
    });
  });

  it('compares a rolling Period read from a later start than its preset gives by the days read', () => {
    // Last 12 months moved to a first Transaction on 1 November: 1–22 November is read.
    expect(
      comparisonPeriod(presetPeriod('rolling-12-months'), { from: '2026-11-01', to: '2026-11-22' }),
    ).toEqual({ from: '2026-10-10', to: '2026-10-31' });
  });
});
