import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { LocationFields, tagsHrefAfterForm } from './form-location';
import { tagsHref, tagsLocationOf } from './location';

describe('tagsHref', () => {
  test('links to the bare page by default', () => {
    expect(tagsHref({})).toBe('/tags');
    expect(tagsHref({ query: '', sort: 'name', period: 'all-time' })).toBe('/tags');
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

  test('reads a bare page as unfiltered, A-Z, over All time', () => {
    expect(tagsLocationOf({})).toEqual({
      tagId: undefined,
      query: '',
      sort: 'name',
      period: 'all-time',
    });
  });

  test('reads an unknown or repeated part as its default', () => {
    expect(
      tagsLocationOf({ tag: ['a', 'b'], q: ['a', 'b'], sort: 'size', period: 'fortnight' }),
    ).toEqual({
      tagId: undefined,
      query: '',
      sort: 'name',
      period: 'all-time',
    });
  });
});

describe('LocationFields', () => {
  const fieldsOf = (props: Parameters<typeof LocationFields>[0]) =>
    renderToStaticMarkup(createElement(LocationFields, props));

  test('carries the parts the form does not set itself', () => {
    const location = { tagId: 'g1', query: 'trip', sort: 'spend', period: 'year-to-date' } as const;
    expect(fieldsOf({ location, omit: ['q'] })).toBe(
      '<input type="hidden" name="tag" value="g1"/>' +
        '<input type="hidden" name="sort" value="spend"/>' +
        '<input type="hidden" name="period" value="year-to-date"/>',
    );
  });

  test('leaves out the defaults, as the page’s href does', () => {
    expect(fieldsOf({ location: { query: '', period: 'all-time' } })).toBe('');
  });
});

describe('tagsHrefAfterForm', () => {
  function form(fields: Record<string, string>): FormData {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    return data;
  }

  test('opens the Tag, keeping the filter, the order and the Period the form was sent from', () => {
    expect(
      tagsHrefAfterForm(form({ q: 'trip', sort: 'spend', period: 'year-to-date' }), 'g2'),
    ).toBe('/tags?tag=g2&q=trip&sort=spend&period=year-to-date');
  });

  test('opens no Tag, keeping the list, after one is deleted', () => {
    expect(tagsHrefAfterForm(form({ q: 'trip' }), undefined)).toBe('/tags?q=trip');
  });

  test('ignores a Period it does not know', () => {
    expect(tagsHrefAfterForm(form({ period: 'fortnight' }), 'g2')).toBe('/tags?tag=g2');
  });
});
