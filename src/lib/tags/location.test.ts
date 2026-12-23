import { describe, expect, test } from 'vitest';
import { tagsHref, tagsLocationOf } from './location';

describe('tagsHref', () => {
  test('links to the bare page by default', () => {
    expect(tagsHref({})).toBe('/tags');
    expect(tagsHref({ query: '', sort: 'latest', period: 'all-time' })).toBe('/tags');
    expect(tagsHref({ sort: 'name' })).toBe('/tags?sort=name');
  });

  test('keeps the Tag, the filter, the order and the Period together', () => {
    expect(
      tagsHref({ tagId: 'g1', query: 'été 2025', sort: 'spend', period: 'year-to-date' }),
    ).toBe('/tags?tag=g1&q=%C3%A9t%C3%A9+2025&sort=spend&period=year-to-date');
  });
});

describe('tagsLocationOf', () => {
  test('reads the Tag, the filter, the order and the Period from the URL', () => {
    expect(
      tagsLocationOf({ tag: 'g1', q: 'trip', sort: 'spend', period: 'rolling-12-months' }),
    ).toEqual({
      tagId: 'g1',
      query: 'trip',
      sort: 'spend',
      period: 'rolling-12-months',
    });
  });

  test('reads a bare page as unfiltered, latest first, over All time', () => {
    expect(tagsLocationOf({})).toEqual({
      tagId: undefined,
      query: '',
      sort: 'latest',
      period: 'all-time',
    });
  });

  test('reads an unknown or repeated part as its default', () => {
    expect(
      tagsLocationOf({ tag: ['a', 'b'], q: ['a', 'b'], sort: 'size', period: 'fortnight' }),
    ).toEqual({
      tagId: undefined,
      query: '',
      sort: 'latest',
      period: 'all-time',
    });
  });
});
