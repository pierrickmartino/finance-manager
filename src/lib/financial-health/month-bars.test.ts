import { describe, expect, it } from 'vitest';
import { isMonthLabelled, monthBars } from './month-bars';

describe('monthBars', () => {
  it('draws amounts above zero up and those below it down, on one scale', () => {
    expect(monthBars([300, -100, 0])).toEqual({
      zeroTop: 75,
      top: 300,
      bars: [
        { top: 0, height: 75 },
        { top: 75, height: 25 },
        { top: 75, height: 0 },
      ],
    });
  });

  it('hangs every bar from the top when each month is below zero', () => {
    expect(monthBars([-50, -100])).toMatchObject({
      zeroTop: 0,
      top: 0,
      bars: [
        { top: 0, height: 50 },
        { top: 0, height: 100 },
      ],
    });
  });

  it('keeps the zero line at the foot with nothing booked', () => {
    expect(monthBars([0, 0]).zeroTop).toBe(100);
  });
});

describe('isMonthLabelled', () => {
  const labelled = (count: number) =>
    Array.from({ length: count }, (_, i) => i).filter((i) => isMonthLabelled(i, count));

  it('labels every month of a short Period, and always the latest', () => {
    expect(labelled(5)).toEqual([0, 1, 2, 3, 4]);
    expect(labelled(13)).toEqual([0, 3, 6, 9, 12]);
  });
});
