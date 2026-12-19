import { describe, expect, it } from 'vitest';
import {
  mortgageDrillHref,
  mortgageDrillOf,
  mortgagePeriodHref,
  mortgagePeriodOf,
  timeLeftLabel,
  trancheAddedMessage,
} from './view';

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

describe('the Mortgage page Period', () => {
  it('reads a known preset, else Last 12 months', () => {
    expect(mortgagePeriodOf({ period: 'year-to-date' })).toBe('year-to-date');
    expect(mortgagePeriodOf({ period: 'forever' })).toBe('rolling-12-months');
    expect(mortgagePeriodOf({ period: ['year-to-date', 'all-time'] })).toBe('rolling-12-months');
    expect(mortgagePeriodOf({})).toBe('rolling-12-months');
  });

  it('keeps the Period in the URL, the default left out', () => {
    expect(mortgagePeriodHref('m1')).toBe('/mortgages/m1');
    expect(mortgagePeriodHref('m1', 'rolling-12-months')).toBe('/mortgages/m1');
    expect(mortgagePeriodHref('m1', 'year-to-date')).toBe('/mortgages/m1?period=year-to-date');
  });
});

describe("a Mortgage figure's Drill-down link", () => {
  it('names the figure, the Tranche if any and the Period, and reads back the same', () => {
    const tranche = mortgageDrillHref('m1', {
      period: 'year-to-date',
      figure: 'principalRepayments',
      trancheId: 't1',
    });
    const total = mortgageDrillHref('m1', {
      period: 'rolling-12-months',
      figure: 'principalRepayments',
    });

    expect(tranche).toBe(
      '/mortgages/m1/drill?figure=principalRepayments&tranche=t1&period=year-to-date',
    );
    expect(total).toBe('/mortgages/m1/drill?figure=principalRepayments');
    expect(
      mortgageDrillOf({ figure: 'principalRepayments', tranche: 't1', period: 'year-to-date' }),
    ).toEqual({ period: 'year-to-date', figure: 'principalRepayments', trancheId: 't1' });
    expect(mortgageDrillOf({ figure: 'principalRepayments' })).toEqual({
      period: 'rolling-12-months',
      figure: 'principalRepayments',
    });
  });

  it('reads the Mortgage interest figure back', () => {
    expect(mortgageDrillOf({ figure: 'mortgageInterest', tranche: 't1' })).toEqual({
      period: 'rolling-12-months',
      figure: 'mortgageInterest',
      trancheId: 't1',
    });
  });

  it('reads an unknown figure as no Drill-down', () => {
    expect(mortgageDrillOf({ figure: 'everything' })).toBeNull();
    expect(mortgageDrillOf({})).toBeNull();
  });
});

describe("a Pledged 3a's Indirect amortisation Drill-down link", () => {
  it('names the Pledged 3a and reads back the same', () => {
    const href = mortgageDrillHref('m1', {
      period: 'year-to-date',
      figure: 'indirectAmortisation',
      pledgedId: 'p1',
    });

    expect(href).toBe(
      '/mortgages/m1/drill?figure=indirectAmortisation&pledged=p1&period=year-to-date',
    );
    expect(
      mortgageDrillOf({ figure: 'indirectAmortisation', pledged: 'p1', period: 'year-to-date' }),
    ).toEqual({ period: 'year-to-date', figure: 'indirectAmortisation', pledgedId: 'p1' });
    expect(mortgageDrillOf({ figure: 'indirectAmortisation' })).toEqual({
      period: 'rolling-12-months',
      figure: 'indirectAmortisation',
    });
  });
});

describe('trancheAddedMessage', () => {
  it('names the Tranche after its loan Account', () => {
    expect(trancheAddedMessage('UBS fixed 2034')).toBe('Tranche UBS fixed 2034 added.');
  });

  it('says a Tranche was added when its Account is not known', () => {
    expect(trancheAddedMessage(undefined)).toBe('Tranche added.');
    expect(trancheAddedMessage('  ')).toBe('Tranche added.');
  });
});
