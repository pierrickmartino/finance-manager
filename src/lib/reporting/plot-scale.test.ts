import { describe, expect, it } from 'vitest';
import { labelSide, scaleOf } from './plot-scale';

describe('scaleOf', () => {
  it('spreads the points across and fits the values and zero top to bottom', () => {
    const scale = scaleOf(3, [-100, 300]);

    expect([scale.x(0), scale.x(1), scale.x(2)]).toEqual([0, 50, 100]);
    expect([scale.y(300), scale.y(0), scale.y(-100)]).toEqual([0, 75, 100]);
  });

  it('centres a single point and keeps a flat zero line in the box', () => {
    const scale = scaleOf(1, [0]);

    expect(scale.x(0)).toBe(50);
    expect(scale.y(0)).toBe(100);
  });
});

describe('labelSide', () => {
  it('keeps a label on the right half inside the plot, ending at its point', () => {
    expect(labelSide(100)).toBe('end');
    expect(labelSide(80)).toBe('end');
  });

  it('starts a label on the left half at its point', () => {
    expect(labelSide(0)).toBe('start');
  });

  it('centres a label on a lone point', () => {
    expect(labelSide(50)).toBe('center');
  });
});
