import { describe, expect, it } from 'vitest';
import { nearestSpot, rateLineSpots } from './rate-line';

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

describe('nearestSpot', () => {
  /** Publication days on the 3rd, the 4th and the 31st, across March. */
  const spots = rateLineSpots({
    ...MARCH,
    start: { date: '2025-03-03', rate: '0.95' },
    points: [
      { date: '2025-03-03', rate: '0.95' },
      { date: '2025-03-04', rate: '0.94' },
      { date: '2025-03-31', rate: '0.93' },
    ],
  });

  it('picks the spot nearest across the date axis, not by its place in the line', () => {
    // Halfway across March is the 16th: nearer the 4th (12 days) than the 31st (15 days).
    expect(nearestSpot(spots, 50)).toBe(1);
    // The 20th is nearer the 31st.
    expect(nearestSpot(spots, (19 / 30) * 100)).toBe(2);
  });

  it('picks the first spot left of the line and the last right of it', () => {
    expect(nearestSpot(spots, 0)).toBe(0);
    expect(nearestSpot(spots, 100)).toBe(2);
  });

  it('picks nothing on a line with no spot', () => {
    expect(nearestSpot([], 50)).toBeNull();
  });
});
