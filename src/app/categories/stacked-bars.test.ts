import { describe, expect, test } from 'vitest';
import type { CategoryTotalInterval } from '@/server/services/categories';
import { seriesColor, stackedBars, upward } from './stacked-bars';

function interval(key: string, valueMinor: number, isPartial = false): CategoryTotalInterval {
  return {
    key,
    label: key,
    from: `${key}-01`,
    to: `${key}-28`,
    valueMinor,
    isPartial,
    isToDate: false,
  };
}

describe('upward', () => {
  test('draws money out up for Expense and Capital, money in up for Income', () => {
    expect(upward('expense', -500)).toBe(500);
    expect(upward('capital', -500)).toBe(500);
    expect(upward('income', 500)).toBe(500);
    expect(upward('expense', 200)).toBe(-200);
  });
});

describe('stackedBars', () => {
  test('stacks each Interval up from zero, in the Categories order, on one scale', () => {
    const plot = stackedBars('expense', [
      { id: 'rent', intervals: [interval('2025-01', -3000), interval('2025-02', -1000)] },
      { id: 'food', intervals: [interval('2025-01', -1000), interval('2025-02', 0)] },
    ]);

    expect(plot.zeroTop).toBe(100);
    expect(plot.bars[0]!.segments).toEqual([
      { id: 'rent', top: 25, height: 75, valueMinor: -3000 },
      { id: 'food', top: 0, height: 25, valueMinor: -1000 },
    ]);
    // An empty part draws nothing.
    expect(plot.bars[1]!.segments).toEqual([
      { id: 'rent', top: 75, height: 25, valueMinor: -1000 },
    ]);
    expect(plot.bars[1]!.totalMinor).toBe(-1000);
  });

  test('hangs a refund below the zero line, stacking down', () => {
    const plot = stackedBars('expense', [
      { id: 'rent', intervals: [interval('2025-01', -3000)] },
      { id: 'refund', intervals: [interval('2025-01', 1000)] },
    ]);

    // Spans 3000 up and 1000 down: zero sits three quarters down.
    expect(plot.zeroTop).toBe(75);
    expect(plot.bars[0]!.segments).toEqual([
      { id: 'rent', top: 0, height: 75, valueMinor: -3000 },
      { id: 'refund', top: 75, height: 25, valueMinor: 1000 },
    ]);
  });

  test('draws Income up', () => {
    const plot = stackedBars('income', [{ id: 'salary', intervals: [interval('2025-01', 5000)] }]);

    expect(plot.bars[0]!.segments).toEqual([
      { id: 'salary', top: 0, height: 100, valueMinor: 5000 },
    ]);
  });

  test('keeps each Interval and whether it is partial; nothing booked leaves no segment', () => {
    const plot = stackedBars('expense', [
      { id: 'rent', intervals: [interval('2025-01', 0, true), interval('2025-02', 0)] },
    ]);

    expect(plot.zeroTop).toBe(100);
    expect(
      plot.bars.map((bar) => [bar.interval.key, bar.interval.isPartial, bar.segments]),
    ).toEqual([
      ['2025-01', true, []],
      ['2025-02', false, []],
    ]);
  });
});

describe('stackedBars topMinor', () => {
  test('is the tallest stack in the group’s direction, which the plot’s top stands for', () => {
    const plot = stackedBars('expense', [
      { id: 'rent', intervals: [interval('2025-01', -3000), interval('2025-02', -1000)] },
      { id: 'food', intervals: [interval('2025-01', -1000), interval('2025-02', 500)] },
    ]);
    expect(plot.topMinor).toBe(4000);
  });

  test('is 0 when nothing runs the group’s way', () => {
    expect(
      stackedBars('income', [{ id: 'a', intervals: [interval('2025-01', -200)] }]).topMinor,
    ).toBe(0);
  });
});

describe('seriesColor', () => {
  test('gives the first eight Categories a palette hue each, the rest the muted "Other" tone', () => {
    const hues = Array.from({ length: 9 }, (_, i) => seriesColor(i));
    expect(new Set(hues.slice(0, 8)).size).toBe(8);
    expect(hues[8]).toBe('var(--color-muted)');
  });
});
