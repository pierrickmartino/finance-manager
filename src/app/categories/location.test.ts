import { describe, expect, test } from 'vitest';
import { categoriesHref, categoriesLocationOf } from './location';

describe('categoriesHref', () => {
  test('links to the bare page by default', () => {
    expect(categoriesHref({})).toBe('/categories');
  });

  test('keeps the group, the Category and the Period together', () => {
    expect(categoriesHref({ groupId: 'g1', categoryId: 'c1', period: 'year-to-date' })).toBe(
      '/categories?group=g1&category=c1&period=year-to-date',
    );
  });

  test('leaves the default Period, Last 12 months, out of the URL', () => {
    expect(categoriesHref({ groupId: 'g1', period: 'rolling-12-months' })).toBe(
      '/categories?group=g1',
    );
  });
});

describe('categoriesLocationOf', () => {
  test('reads the group, the Category and the Period from the URL', () => {
    expect(categoriesLocationOf({ group: 'g1', category: 'c1', period: 'all-time' })).toEqual({
      groupId: 'g1',
      categoryId: 'c1',
      period: 'all-time',
    });
  });

  test('reads a missing, unknown or repeated part as its default', () => {
    expect(categoriesLocationOf({ group: ['g1', 'g2'], period: 'fortnight' })).toEqual({
      groupId: undefined,
      categoryId: undefined,
      period: 'rolling-12-months',
    });
  });

  test('reads back what categoriesHref writes', () => {
    const href = categoriesHref({ groupId: 'g1', categoryId: 'c1', period: 'quarter-to-date' });
    const params = Object.fromEntries(new URL(href, 'http://localhost').searchParams);
    expect(categoriesLocationOf(params)).toEqual({
      groupId: 'g1',
      categoryId: 'c1',
      period: 'quarter-to-date',
    });
  });
});
