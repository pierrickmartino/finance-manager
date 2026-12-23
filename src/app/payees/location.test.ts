import { describe, expect, test } from 'vitest';
import { payeesHref, payeesLocationOf } from './location';

describe('payeesHref', () => {
  test('links to the bare page by default', () => {
    expect(payeesHref({})).toBe('/payees');
  });

  test('keeps the Payee, and the filter together', () => {
    expect(payeesHref({ payeeId: 'p1', query: 'café' })).toBe('/payees?payee=p1&q=caf%C3%A9');
  });

  test('leaves an empty filter out of the URL', () => {
    expect(payeesHref({ payeeId: 'p1', query: '' })).toBe('/payees?payee=p1');
  });

  test('keeps the Period with the Payee, and the filter', () => {
    expect(payeesHref({ payeeId: 'p1', query: 'coop', period: 'year-to-date' })).toBe(
      '/payees?payee=p1&q=coop&period=year-to-date',
    );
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

  test('reads the Payee, the filter and the Period from the URL', () => {
    expect(payeesLocationOf({ payee: 'p1', q: 'coop', period: 'all-time' })).toEqual({
      payeeId: 'p1',
      query: 'coop',
      period: 'all-time',
    });
  });

  test('reads a bare page as the map, unfiltered, over Last 12 months', () => {
    expect(payeesLocationOf({})).toEqual({
      payeeId: undefined,
      query: '',
      period: 'rolling-12-months',
    });
  });

  test('ignores the order an old link may carry', () => {
    expect(payeesHref(payeesLocationOf({ q: 'coop', sort: 'spend' }))).toBe('/payees?q=coop');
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
