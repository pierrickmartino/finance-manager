import { describe, expect, it } from 'vitest';
import { defaultTaxYear, taxYearDates, taxYearOf, taxYearsFrom, offeredTaxYear } from './year';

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

describe('taxYearsFrom', () => {
  it('offers every year from the first Transaction to the current one, latest first', () => {
    expect(taxYearsFrom('2023-12-31', '2026-01-01')).toEqual([2026, 2025, 2024, 2023]);
  });

  it('always offers the last complete year, which the page opens on', () => {
    expect(taxYearsFrom('2026-02-01', '2026-03-20')).toEqual([2026, 2025]);
    expect(taxYearsFrom('2027-01-01', '2026-03-20')).toEqual([2026, 2025]);
    expect(taxYearsFrom(null, '2026-03-20')).toEqual([2026, 2025]);
  });

  it('offers no year before the first a Tax file can be read for', () => {
    expect(taxYearsFrom('0202-01-01', '2026-03-20').at(-1)).toBe(1900);
  });
});

describe('taxYearOf', () => {
  const years = [2026, 2025, 2024];
  const read = (param: string | string[] | undefined) => taxYearOf(param, years, '2026-03-20');

  it('reads a year offered', () => {
    expect(read('2024')).toBe(2024);
    expect(read('2026')).toBe(2026);
  });

  it.each([undefined, '', 'abc', '2024.0', '02024', '-2024', '2023', '2027', ['2024', '2026']])(
    'reads %j as the last complete year',
    (param) => expect(read(param)).toBe(2025),
  );
});

describe('offeredTaxYear', () => {
  const read = (param: string | string[] | undefined) => offeredTaxYear(param, [2026, 2025]);

  it('reads a year offered', () => {
    expect(read('2025')).toBe(2025);
  });

  it.each([undefined, '', 'abc', '2025.0', '2024', '2027', ['2025', '2025']])(
    'finds none in %j',
    (param) => expect(read(param)).toBeNull(),
  );
});
