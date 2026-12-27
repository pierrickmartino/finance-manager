import { describe, expect, it } from 'vitest';
import { simulateRate, startingRate, type RateStressYear } from './rate-stress';

const YEAR: RateStressYear = {
  from: '2025-07-01',
  to: '2026-06-30',
  interestMinor: 26_230_00,
  profitMinor: 8_077_00,
  unclassifiedMinor: 0,
  effectiveRateBasisPoints: 132,
  withheld: null,
};

describe('simulateRate', () => {
  it("replaces the year's booked interest with the simulated one", () => {
    expect(simulateRate({ owedMinor: 1_990_000_00, year: YEAR }, 300)).toEqual({
      yearlyInterestMinor: 59_700_00,
      monthlyInterestMinor: 4_975_00,
      additionalCostMinor: 33_470_00,
      profitMinor: -25_393_00,
    });
  });

  it('costs nothing at 0%, and gives the booked interest back to the Profit', () => {
    expect(simulateRate({ owedMinor: 1_990_000_00, year: YEAR }, 0)).toEqual({
      yearlyInterestMinor: 0,
      monthlyInterestMinor: 0,
      additionalCostMinor: -26_230_00,
      profitMinor: 34_307_00,
    });
  });

  it('keeps the interest but compares nothing with a withheld year', () => {
    const year: RateStressYear = { ...YEAR, withheld: { kind: 'debtGrew' } };

    expect(simulateRate({ owedMinor: 100_000_00, year }, 500)).toEqual({
      yearlyInterestMinor: 5_000_00,
      monthlyInterestMinor: 416_67,
      additionalCostMinor: null,
      profitMinor: null,
    });
  });
});

describe('startingRate', () => {
  it("starts at the slider's step nearest to the Effective rate", () => {
    expect(startingRate(YEAR)).toBe(130);
    expect(startingRate({ ...YEAR, effectiveRateBasisPoints: 133 })).toBe(135);
  });

  it('stays on the slider', () => {
    expect(startingRate({ ...YEAR, effectiveRateBasisPoints: 900 })).toBe(600);
    expect(startingRate({ ...YEAR, effectiveRateBasisPoints: -20 })).toBe(0);
  });

  it('starts at 3% with no Effective rate, or one read from a withheld year', () => {
    expect(startingRate({ ...YEAR, effectiveRateBasisPoints: null })).toBe(300);
    expect(startingRate({ ...YEAR, withheld: { kind: 'noInterest', mortgages: ['Home'] } })).toBe(
      300,
    );
  });
});
