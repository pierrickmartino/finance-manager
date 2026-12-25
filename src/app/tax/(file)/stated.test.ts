import { describe, expect, test } from 'vitest';
import { isInCredit, owedTotal, statedMinor } from './stated';

describe('what a balance is stated as', () => {
  test('a debt carries no minus under its own heading', () => {
    expect(statedMinor({ kind: 'loan' }, -5_000_00)).toBe(5_000_00);
    expect(owedTotal({ chfMinor: -5_250_50, unconvertedCount: 1 })).toEqual({
      chfMinor: 5_250_50,
      unconvertedCount: 1,
    });
  });

  test('an overdrawn Account keeps its minus', () => {
    expect(statedMinor({ kind: 'current' }, -30_00)).toBe(-30_00);
  });

  test('a loan in credit is told apart from one that owes', () => {
    expect(statedMinor({ kind: 'loan' }, 20_00)).toBe(-20_00);
    expect(isInCredit({ kind: 'loan', balanceMinor: 20_00 })).toBe(true);
    expect(isInCredit({ kind: 'loan', balanceMinor: 0 })).toBe(false);
    expect(isInCredit({ kind: 'loan', balanceMinor: -20_00 })).toBe(false);
    expect(isInCredit({ kind: 'current', balanceMinor: 20_00 })).toBe(false);
  });
});
