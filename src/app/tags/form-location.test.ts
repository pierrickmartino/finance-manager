import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { LocationFields, tagsHrefAfterForm } from './form-location';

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
