import { describe, expect, it } from 'vitest';
import { sparkline } from './sparkline';

describe('sparkline', () => {
  it('fits the line between its own low and high, the area closed down to the bottom', () => {
    expect(sparkline([100, 300, 200])).toEqual({
      line: 'M0,90 L50,10 L100,50',
      area: 'M0,90 L50,10 L100,50 L100,100 L0,100 Z',
      spots: [
        { x: 0, y: 90 },
        { x: 50, y: 10 },
        { x: 100, y: 50 },
      ],
    });
  });

  it('draws a flat line across the middle', () => {
    expect(sparkline([7, 7])?.line).toBe('M0,50 L100,50');
  });

  it('draws nothing for fewer than two points', () => {
    expect(sparkline([7])).toBeNull();
    expect(sparkline([])).toBeNull();
  });
});
