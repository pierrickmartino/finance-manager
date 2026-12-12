import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { LocationFields, type PayeesLocationField } from './form-location';
import type { PayeesPageLocation } from './location';

/** The hidden fields LocationFields renders, as name=value pairs. */
function fieldsOf(location: PayeesPageLocation, omit?: PayeesLocationField[]): string[] {
  const markup = renderToStaticMarkup(createElement(LocationFields, { location, omit }));
  return [...markup.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)"\/>/g)].map(
    ([, name, value]) => `${name}=${value}`,
  );
}

const EVERY_PART: PayeesPageLocation = {
  payeeId: 'p1',
  query: 'coop',
  sort: 'spend',
  period: 'all-time',
};

describe('LocationFields', () => {
  test('carries every part of the location', () => {
    expect(fieldsOf(EVERY_PART)).toEqual(['payee=p1', 'q=coop', 'sort=spend', 'period=all-time']);
  });

  test('leaves out the parts the form sets itself', () => {
    expect(fieldsOf(EVERY_PART, ['q'])).toEqual(['payee=p1', 'sort=spend', 'period=all-time']);
    expect(fieldsOf(EVERY_PART, ['payee'])).toEqual(['q=coop', 'sort=spend', 'period=all-time']);
  });

  test('leaves out the defaults, as the page’s href does', () => {
    expect(fieldsOf({ query: '', sort: 'name', period: 'rolling-12-months' })).toEqual([]);
  });
});
