import { describe, expect, test } from 'vitest';
import { squarify } from './treemap';

const WIDTH = 1000;
const HEIGHT = 600;

describe('squarify', () => {
  test('gives each value its share of the area, in order', () => {
    const rects = squarify([50, 30, 15, 5], WIDTH, HEIGHT);
    expect(rects.map(({ w, h }) => Math.round((w * h) / ((WIDTH * HEIGHT) / 100)))).toEqual([
      50, 30, 15, 5,
    ]);
  });

  test('keeps every rectangle inside the box, none over another', () => {
    const rects = squarify([400, 220, 90, 60, 33, 12, 12, 5, 1], WIDTH, HEIGHT);
    const slack = 0.001;
    for (const { x, y, w, h } of rects) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(WIDTH + slack);
      expect(y + h).toBeLessThanOrEqual(HEIGHT + slack);
    }
    rects.forEach((a, i) =>
      rects.slice(i + 1).forEach((b) => {
        const isApart =
          a.x + a.w <= b.x + slack ||
          b.x + b.w <= a.x + slack ||
          a.y + a.h <= b.y + slack ||
          b.y + b.h <= a.y + slack;
        expect(isApart).toBe(true);
      }),
    );
  });

  test('draws equal values close to square', () => {
    for (const { w, h } of squarify(Array(6).fill(1), WIDTH, HEIGHT)) {
      expect(Math.max(w / h, h / w)).toBeLessThan(2);
    }
  });

  test('draws no sliver when a large value comes last', () => {
    const rects = squarify([50, 20, 14, 10, 6, 40], 358, 640);
    for (const { w, h } of rects) expect(Math.max(w / h, h / w)).toBeLessThan(4);
    // Still in the values' order: the last is the second largest.
    expect(rects[5]!.w * rects[5]!.h).toBeGreaterThan(rects[1]!.w * rects[1]!.h);
  });

  test('fills the box with a single value', () => {
    expect(squarify([7], WIDTH, HEIGHT)).toEqual([{ x: 0, y: 0, w: WIDTH, h: HEIGHT }]);
  });

  test('draws nothing without values, or in an empty box', () => {
    expect(squarify([], WIDTH, HEIGHT)).toEqual([]);
    expect(squarify([1, 2], 0, HEIGHT).every(({ w, h }) => w * h === 0)).toBe(true);
  });
});
