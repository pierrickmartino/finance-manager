import { describe, expect, test } from 'vitest';
import { orderBySpend, parseListOrder } from './spend-order';

function item(name: string): { id: string; name: string } {
  return { id: `p-${name}`, name };
}

describe('orderBySpend', () => {
  test('puts the most negative total first, then zero/positive and inactive items A-Z', () => {
    // The items come A-Z, as the list shows them.
    const items = ['Amazon', 'Coop', 'Employer', 'Idle', 'Migros', 'Netflix', 'Zalando'].map(item);
    const totals = new Map<string, { totalMinor: number | null }>([
      ['p-Amazon', { totalMinor: 0 }],
      ['p-Coop', { totalMinor: -45000 }],
      ['p-Employer', { totalMinor: 600000 }],
      ['p-Idle', { totalMinor: null }],
      ['p-Migros', { totalMinor: -120000 }],
      ['p-Netflix', { totalMinor: -2099 }],
    ]);

    expect(orderBySpend(items, totals).map((p) => p.name)).toEqual([
      'Migros',
      'Coop',
      'Netflix',
      'Amazon',
      'Employer',
      'Idle',
      'Zalando',
    ]);
  });

  test('puts the items with nothing in the Period last, after those that netted zero or more', () => {
    const items = [item('Aldi'), item('Bolt'), item('Coop'), item('Denner')];
    const totals = new Map<string, { totalMinor: number | null }>([
      ['p-Aldi', { totalMinor: null }],
      ['p-Bolt', { totalMinor: 0 }],
      ['p-Coop', { totalMinor: 1500 }],
    ]);
    expect(orderBySpend(items, totals).map((p) => p.name)).toEqual([
      'Bolt',
      'Coop',
      'Aldi',
      'Denner',
    ]);
  });

  test('keeps the A-Z order between items that spent the same', () => {
    const items = [item('Apple'), item('Bolt')];
    const totals = new Map([
      ['p-Apple', { totalMinor: -500 }],
      ['p-Bolt', { totalMinor: -500 }],
    ]);
    expect(orderBySpend(items, totals).map((p) => p.name)).toEqual(['Apple', 'Bolt']);
  });

  test('leaves the items it is given untouched', () => {
    const items = [item('Apple'), item('Bolt')];
    orderBySpend(items, new Map([['p-Bolt', { totalMinor: -1 }]]));
    expect(items.map((p) => p.name)).toEqual(['Apple', 'Bolt']);
  });
});

describe('parseListOrder', () => {
  test('reads "spend" as the spend order', () => {
    expect(parseListOrder('spend')).toBe('spend');
  });

  test('falls back to A-Z for anything else', () => {
    expect(parseListOrder(undefined)).toBe('name');
    expect(parseListOrder('size')).toBe('name');
    expect(parseListOrder(['spend'])).toBe('name');
  });
});
