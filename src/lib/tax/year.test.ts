import { describe, expect, it } from 'vitest';
import { defaultTaxYear, taxYearDates } from './year';

describe('defaultTaxYear', () => {
  it('is the last complete calendar year, on its first and its last day', () => {
    expect(defaultTaxYear('2026-01-01')).toBe(2025);
    expect(defaultTaxYear('2026-12-31')).toBe(2025);
  });
});

describe('taxYearDates', () => {
  it('runs from 1 January to 31 December for a year that has ended', () => {
    expect(taxYearDates(2025, '2026-01-01')).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
      isToDate: false,
    });
  });

  it('stops today for the current year, which is complete on its last day', () => {
    expect(taxYearDates(2026, '2026-03-20')).toEqual({
      from: '2026-01-01',
      to: '2026-03-20',
      isToDate: true,
    });
    expect(taxYearDates(2026, '2026-12-31')).toMatchObject({ to: '2026-12-31', isToDate: true });
  });
});
