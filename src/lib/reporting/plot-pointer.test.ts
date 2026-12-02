import { describe, expect, it } from 'vitest';
import { alongPlot, nearestIndex, steppedIndex } from './plot-pointer';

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

describe('alongPlot', () => {
  it('reads 0 at the left edge and 1 at the last whole pixel', () => {
    // A 259.3px plot: the pointer, in whole pixels, reaches 259px past its left edge at most.
    expect(alongPlot(0, 259.3)).toBe(0);
    expect(alongPlot(259, 259.3)).toBe(1);
  });

  it('lets the last whole pixel pick the last point, however narrow the points', () => {
    // 365 days on 259px: about 0.7px a day.
    expect(nearestIndex(alongPlot(259, 259.3), 365)).toBe(364);
    // The plot's left edge half a pixel in: its last whole pixel is 258.5px along.
    expect(nearestIndex(alongPlot(258.5, 259.3), 365)).toBe(364);
    expect(nearestIndex(alongPlot(255, 259.3), 365)).toBeLessThan(364);
  });

  it('stays within 0 and 1 for a pointer at or past the edges', () => {
    expect(alongPlot(-1, 200)).toBe(0);
    expect(alongPlot(199.6, 200)).toBe(1);
    expect(alongPlot(250, 200)).toBe(1);
  });

  it('reads 0 on a plot too narrow to measure', () => {
    expect(alongPlot(0, 0)).toBe(0);
    expect(alongPlot(0, 1)).toBe(0);
  });
});
