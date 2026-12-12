import { describe, expect, test } from 'vitest';
import type { Payee } from '@/server/services/payees';
import { orderBySpend, parsePayeeSort } from './sort';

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
