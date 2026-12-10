import { describe, expect, it } from 'vitest';
import { rateLineSpots } from './rate-line';

/** Over March 2025 to the 31st: 30 days across the plot. */
const MARCH = { from: '2025-03-01', to: '2025-03-31' };

describe('rateLineSpots', () => {
  it('lays each point on a date axis, so a gap keeps its true width', () => {
    const spots = rateLineSpots({
      ...MARCH,
      start: { date: '2025-03-03', rate: '0.95' },
      points: [
        { date: '2025-03-03', rate: '0.95' },
        { date: '2025-03-04', rate: '0.94' },
        { date: '2025-03-31', rate: '0.93' },
      ],
    });

    expect(spots.map((spot) => spot.x)).toEqual([(2 / 30) * 100, (3 / 30) * 100, 100]);
  });

  it('starts the line on the Period’s first day at the rate in effect then', () => {
    const spots = rateLineSpots({
      ...MARCH,
      start: { date: '2025-02-28', rate: '0.94' },
      points: [{ date: '2025-03-03', rate: '0.9412' }],
    });

    expect(spots[0]).toMatchObject({ date: '2025-03-01', rate: '0.94', x: 0 });
    expect(spots).toHaveLength(2);
  });

  it('puts the highest rate at the top and the lowest at the bottom, inside the plot', () => {
    const spots = rateLineSpots({
      ...MARCH,
      start: { date: '2025-03-01', rate: '0.96' },
      points: [
        { date: '2025-03-01', rate: '0.96' },
        { date: '2025-03-10', rate: '0.92' },
        { date: '2025-03-20', rate: '0.94' },
      ],
    });

    const [high, low, middle] = spots.map((spot) => spot.y);
    expect(high).toBeLessThan(middle!);
    expect(middle).toBeLessThan(low!);
    expect(high).toBeGreaterThan(0);
    expect(low).toBeLessThan(100);
  });

  it('draws an unchanged rate across the middle', () => {
    const spots = rateLineSpots({
      ...MARCH,
      start: { date: '2025-02-28', rate: '0.94' },
      points: [{ date: '2025-03-03', rate: '0.94' }],
    });

    expect(spots.map((spot) => spot.y)).toEqual([50, 50]);
  });
});
