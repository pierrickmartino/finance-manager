import { expect, test } from 'vitest';
import type { SearchItem } from '@/lib/search/items';
import { ACTION_ENTRIES, groupEntries, itemEntry, PAGE_ENTRIES } from './search-entries';

const payee = (id: string): SearchItem => ({
  kind: 'payee',
  id,
  name: id,
  detail: null,
  parentId: null,
  isArchived: false,
});

test('offers every page, History and Settings included', () => {
  expect(PAGE_ENTRIES.map((entry) => entry.name)).toEqual(
    expect.arrayContaining(['Analytics', 'Banks', 'History', 'Settings']),
  );
});

test("opens a page's Add drawer from an action", () => {
  expect(ACTION_ENTRIES).toContainEqual(
    expect.objectContaining({ name: 'Add Payee', href: '/payees?add=payee' }),
  );
});

test('says what an item is when it has no detail, and that it is archived', () => {
  expect(itemEntry(payee('Coop')).detail).toBe('Payee');
  const account: SearchItem = {
    ...payee('Old'),
    kind: 'account',
    detail: 'UBS · CHF',
    isArchived: true,
  };
  expect(itemEntry(account).detail).toBe('UBS · CHF · Archived');
});

test('groups by kind, pages first and actions last, counting what it leaves out', () => {
  const groups = groupEntries(
    [ACTION_ENTRIES[0]!, ...['a', 'b', 'c'].map((id) => itemEntry(payee(id))), PAGE_ENTRIES[0]!],
    2,
  );

  expect(groups.map((group) => [group.heading, group.entries.length, group.total])).toEqual([
    ['Pages', 1, 1],
    ['Payees', 2, 3],
    ['Actions', 1, 1],
  ]);
});
