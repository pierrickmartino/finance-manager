import { describe, expect, test } from 'vitest';
import { pageNumbers } from './page-numbers';

describe('pageNumbers', () => {
  test('lists every page when there are few', () => {
    expect(pageNumbers(2, 4)).toEqual([1, 2, 3, 4]);
  });

  test('keeps the first, the last and the current page with its neighbours, gaps between', () => {
    expect(pageNumbers(9, 17)).toEqual([1, 'gap', 8, 9, 10, 'gap', 17]);
  });

  test('leaves no gap where only one page would be skipped', () => {
    expect(pageNumbers(3, 17)).toEqual([1, 2, 3, 4, 'gap', 17]);
    expect(pageNumbers(4, 17)).toEqual([1, 2, 3, 4, 5, 'gap', 17]);
  });

  test('lists nothing for a single page', () => {
    expect(pageNumbers(1, 1)).toEqual([]);
  });
});
