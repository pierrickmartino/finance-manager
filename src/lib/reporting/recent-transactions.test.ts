import { describe, expect, it } from 'vitest';
import { directionOf, relativeDay } from './recent-transactions';

describe('directionOf', () => {
  it('reads a whole Transfer side as a Transfer, whichever way its money went', () => {
    expect(directionOf({ transferId: 'tr-1', amountMinor: -5000 })).toBe('transfer');
    expect(directionOf({ transferId: 'tr-1', amountMinor: 5000 })).toBe('transfer');
  });

  it('reads money in as received', () => {
    expect(directionOf({ transferId: null, amountMinor: 250000 })).toBe('received');
  });

  it('reads money out as paid', () => {
    expect(directionOf({ transferId: null, amountMinor: -4250 })).toBe('paid');
  });

  it('reads a Split with a Transfer line by its overall sign', () => {
    // The Transfer is on a Split line, so the Transaction itself carries no Transfer id.
    expect(directionOf({ transferId: null, amountMinor: -12000 })).toBe('paid');
    expect(directionOf({ transferId: null, amountMinor: 12000 })).toBe('received');
  });

  it('reads an Unclassified Transaction by its sign', () => {
    expect(directionOf({ transferId: null, amountMinor: 999 })).toBe('received');
    expect(directionOf({ transferId: null, amountMinor: -999 })).toBe('paid');
  });

  it('reads a zero amount as paid: no money came in', () => {
    expect(directionOf({ transferId: null, amountMinor: 0 })).toBe('paid');
  });
});

describe('relativeDay', () => {
  it('names today and yesterday', () => {
    expect(relativeDay(0)).toBe('Today');
    expect(relativeDay(1)).toBe('Yesterday');
  });

  it('gives up from two days back, so the caller shows the date in the format of Settings', () => {
    for (const daysAgo of [2, 6, 7, 40]) expect(relativeDay(daysAgo)).toBeNull();
  });

  it('gives up on a booking date in the future', () => {
    expect(relativeDay(-1)).toBeNull();
  });
});
