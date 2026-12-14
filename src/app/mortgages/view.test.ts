import { describe, expect, it } from 'vitest';
import { timeLeftLabel } from './view';

describe('timeLeftLabel', () => {
  it.each([
    [{ maturityDate: '2034-01-01', monthsLeft: 114 }, '9 years 6 months'],
    [{ maturityDate: '2034-01-01', monthsLeft: 120 }, '10 years'],
    [{ maturityDate: '2025-01-01', monthsLeft: 13 }, '1 year 1 month'],
    [{ maturityDate: '2024-08-01', monthsLeft: 1 }, '1 month'],
    [{ maturityDate: '2024-07-15', monthsLeft: 0 }, 'Under a month'],
    [{ maturityDate: '2024-06-30', monthsLeft: 0 }, 'Matured'],
    [{ maturityDate: '2024-01-01', monthsLeft: 0 }, 'Matured'],
    [{ maturityDate: null, monthsLeft: null }, 'No Maturity date'],
  ])('reads %o on 2024-06-30 as "%s"', (tranche, expected) => {
    expect(timeLeftLabel(tranche, '2024-06-30')).toBe(expected);
  });
});
