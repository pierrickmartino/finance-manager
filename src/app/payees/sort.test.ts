import { describe, expect, test } from 'vitest';
import type { Payee } from '@/server/services/payees';
import { orderBySpend, parsePayeeSort, payeesHref, payeesLocationOf } from './sort';

function payee(name: string): Payee {
  return { id: `p-${name}`, name, website: null, transactionCount: 0 };
}

describe('orderBySpend', () => {
  test('puts the most negative Payee total first, then zero/positive and inactive Payees A-Z', () => {
    // The Payees come A-Z, as the list shows them.
    const payees = ['Amazon', 'Coop', 'Employer', 'Idle', 'Migros', 'Netflix', 'Zalando'].map(
      payee,
    );
    const totals = new Map<string, { totalMinor: number | null }>([
      ['p-Amazon', { totalMinor: 0 }],
      ['p-Coop', { totalMinor: -45000 }],
      ['p-Employer', { totalMinor: 600000 }],
      ['p-Idle', { totalMinor: null }],
      ['p-Migros', { totalMinor: -120000 }],
      ['p-Netflix', { totalMinor: -2099 }],
    ]);

    expect(orderBySpend(payees, totals).map((p) => p.name)).toEqual([
      'Migros',
      'Coop',
      'Netflix',
      'Amazon',
      'Employer',
      'Idle',
      'Zalando',
    ]);
  });

  test('puts the Payees with nothing in the Period last, after those that netted zero or more', () => {
    const payees = [payee('Aldi'), payee('Bolt'), payee('Coop'), payee('Denner')];
    const totals = new Map<string, { totalMinor: number | null }>([
      ['p-Aldi', { totalMinor: null }],
      ['p-Bolt', { totalMinor: 0 }],
      ['p-Coop', { totalMinor: 1500 }],
    ]);
    expect(orderBySpend(payees, totals).map((p) => p.name)).toEqual([
      'Bolt',
      'Coop',
      'Aldi',
      'Denner',
    ]);
  });

  test('keeps the A-Z order between Payees that spent the same', () => {
    const payees = [payee('Apple'), payee('Bolt')];
    const totals = new Map([
      ['p-Apple', { totalMinor: -500 }],
      ['p-Bolt', { totalMinor: -500 }],
    ]);
    expect(orderBySpend(payees, totals).map((p) => p.name)).toEqual(['Apple', 'Bolt']);
  });

  test('leaves the Payees it is given untouched', () => {
    const payees = [payee('Apple'), payee('Bolt')];
    orderBySpend(payees, new Map([['p-Bolt', { totalMinor: -1 }]]));
    expect(payees.map((p) => p.name)).toEqual(['Apple', 'Bolt']);
  });
});

describe('parsePayeeSort', () => {
  test('reads "spend" as the spend order', () => {
    expect(parsePayeeSort('spend')).toBe('spend');
  });

  test('falls back to A-Z for anything else', () => {
    expect(parsePayeeSort(undefined)).toBe('name');
    expect(parsePayeeSort('size')).toBe('name');
    expect(parsePayeeSort(['spend'])).toBe('name');
  });
});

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
