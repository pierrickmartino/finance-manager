import { describe, expect, test } from 'vitest';
import { nextBar } from './next-bar';

describe('nextBar', () => {
  test('steps left and right, stopping at either end', () => {
    expect(nextBar('ArrowRight', 3, 13)).toBe(4);
    expect(nextBar('ArrowLeft', 3, 13)).toBe(2);
    expect(nextBar('ArrowLeft', 0, 13)).toBe(0);
    expect(nextBar('ArrowRight', 12, 13)).toBe(12);
  });

  test('goes to the first and last bar with Home and End', () => {
    expect(nextBar('Home', 7, 13)).toBe(0);
    expect(nextBar('End', 2, 13)).toBe(12);
  });

  test('leaves any other key alone', () => {
    expect(nextBar('ArrowUp', 3, 13)).toBeNull();
    expect(nextBar('Enter', 3, 13)).toBeNull();
  });
});
