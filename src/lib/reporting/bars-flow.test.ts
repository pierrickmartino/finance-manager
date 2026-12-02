import { describe, expect, it } from 'vitest';
import { averageProfitOf, type IntervalPair } from './bars-flow';

const pair = (income: number, expense: number, isPartial = false): IntervalPair => ({
  label: 'March 2026',
  key: '2026-03',
  isPartial,
  isRunning: false,
  income,
  expense,
  incomeHref: '/drill',
  expenseHref: '/drill',
});

describe('averageProfitOf', () => {
  it('averages income minus expense over the complete Intervals, rounded as the engine rounds', () => {
    expect(averageProfitOf([pair(500_00, 200_00), pair(100_00, 300_01)])).toBe(50_00);
  });

  it('leaves out a partial Interval, which would drag the average down', () => {
    expect(averageProfitOf([pair(500_00, 100_00), pair(10_00, 900_00, true)])).toBe(400_00);
  });

  it('is null with no complete Interval, never an average of nothing', () => {
    expect(averageProfitOf([pair(500_00, 100_00, true)])).toBeNull();
    expect(averageProfitOf([])).toBeNull();
  });
});
