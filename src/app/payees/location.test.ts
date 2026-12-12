import { describe, expect, test } from 'vitest';
import { payeesHref, payeesLocationOf } from './location';

describe('payeesHref', () => {
  test('links to the bare page by default', () => {
    expect(payeesHref({})).toBe('/payees');
  });

  test('keeps the Payee, the filter and the spend order together', () => {
    expect(payeesHref({ payeeId: 'p1', query: 'café', sort: 'spend' })).toBe(
      '/payees?payee=p1&q=caf%C3%A9&sort=spend',
    );
  });

  test('leaves the default A-Z order and an empty filter out of the URL', () => {
    expect(payeesHref({ payeeId: 'p1', query: '', sort: 'name' })).toBe('/payees?payee=p1');
  });

  test('keeps the Period with the Payee, the filter and the order', () => {
    expect(
      payeesHref({ payeeId: 'p1', query: 'coop', sort: 'spend', period: 'year-to-date' }),
    ).toBe('/payees?payee=p1&q=coop&sort=spend&period=year-to-date');
  });

  test('leaves the default Period, Last 12 months, out of the URL', () => {
    expect(payeesHref({ payeeId: 'p1', period: 'rolling-12-months' })).toBe('/payees?payee=p1');
  });
});

describe('payeesLocationOf', () => {
  /** The search parameters of a Payees page href, as the page receives them. */
  function paramsOf(href: string): Record<string, string> {
    return Object.fromEntries(new URL(href, 'http://localhost').searchParams);
  }

  test('reads the Payee, the filter, the order and the Period from the URL', () => {
    expect(payeesLocationOf({ payee: 'p1', q: 'coop', sort: 'spend', period: 'all-time' })).toEqual(
      { payeeId: 'p1', query: 'coop', sort: 'spend', period: 'all-time' },
    );
  });

  test('reads a bare page as A-Z, unfiltered, over Last 12 months', () => {
    expect(payeesLocationOf({})).toEqual({
      payeeId: undefined,
      query: '',
      sort: 'name',
      period: 'rolling-12-months',
    });
  });

  test('falls back to Last 12 months on an unknown or repeated Period', () => {
    expect(payeesLocationOf({ period: 'fortnight' }).period).toBe('rolling-12-months');
    expect(payeesLocationOf({ period: ['all-time', 'year-to-date'] }).period).toBe(
      'rolling-12-months',
    );
  });

  test('round-trips every part of the location through its href', () => {
    const location = {
      payeeId: 'p1',
      query: 'café & co',
      sort: 'spend',
      period: 'quarter-to-date',
    } as const;
    expect(payeesLocationOf(paramsOf(payeesHref(location)))).toEqual(location);
  });

  test('round-trips the defaults through the bare page', () => {
    const location = payeesLocationOf({});
    expect(payeesHref(location)).toBe('/payees');
    expect(payeesLocationOf(paramsOf(payeesHref(location)))).toEqual(location);
  });
});
