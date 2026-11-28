import { describe, expect, it } from 'vitest';
import { nearestIndex, steppedIndex } from './plot-pointer';

describe('steppedIndex', () => {
  it('steps one point left or right with the arrow keys', () => {
    expect(steppedIndex('ArrowLeft', 2, 5)).toBe(1);
    expect(steppedIndex('ArrowRight', 2, 5)).toBe(3);
  });

  it('stays on the end point when an arrow would step past it', () => {
    expect(steppedIndex('ArrowLeft', 0, 5)).toBe(0);
    expect(steppedIndex('ArrowRight', 4, 5)).toBe(4);
  });

  it('jumps to the first point on Home and the last on End', () => {
    expect(steppedIndex('Home', 3, 5)).toBe(0);
    expect(steppedIndex('End', 1, 5)).toBe(4);
  });

  it('leaves any other key to the page', () => {
    expect(steppedIndex('ArrowUp', 2, 5)).toBeNull();
    expect(steppedIndex('Enter', 2, 5)).toBeNull();
    expect(steppedIndex('a', 2, 5)).toBeNull();
  });
});

describe('nearestIndex', () => {
  it('picks the point nearest how far across the plot the pointer is', () => {
    // Five points sit at 0, 25, 50, 75 and 100 percent across.
    expect(nearestIndex(0, 5)).toBe(0);
    expect(nearestIndex(0.1, 5)).toBe(0);
    expect(nearestIndex(0.2, 5)).toBe(1);
    expect(nearestIndex(0.6, 5)).toBe(2);
    expect(nearestIndex(1, 5)).toBe(4);
  });

  it('keeps a pointer past either edge on the end point', () => {
    expect(nearestIndex(-0.3, 5)).toBe(0);
    expect(nearestIndex(1.4, 5)).toBe(4);
  });

  it('picks the only point of a one-point plot', () => {
    expect(nearestIndex(0.9, 1)).toBe(0);
  });
});
