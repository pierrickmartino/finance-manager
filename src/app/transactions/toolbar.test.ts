import { describe, expect, test } from 'vitest';
import { searchValues } from './search';
import {
  datePresets,
  filterChips,
  moreFiltersCount,
  pageNumbers,
  type FilterLists,
} from './toolbar';

const LISTS: FilterLists = {
  accounts: [{ id: 'acc-1', name: 'Private' }],
  payees: [{ id: 'pay-1', name: 'Migros' }],
  groups: [{ id: 'grp-1', name: 'Food', categories: [{ id: 'cat-1', name: 'Groceries' }] }],
  tags: [{ id: 'tag-1', name: 'holiday' }],
};

const formatDate = (iso: string) => `[${iso}]`;

describe('datePresets', () => {
  test('spans this and last month, the last 90 days, this year and all time from today', () => {
    const presets = datePresets('2026-03-15');

    expect(presets).toEqual([
      { label: 'This month', from: '2026-03-01', to: '2026-03-31' },
      { label: 'Last month', from: '2026-02-01', to: '2026-02-28' },
      { label: 'Last 90 days', from: '2025-12-16', to: '2026-03-15' },
      { label: 'This year', from: '2026-01-01', to: '2026-12-31' },
      { label: 'All time', from: '', to: '' },
    ]);
  });

  test('reaches back into last year for last month in January', () => {
    const lastMonth = datePresets('2026-01-10')[1];

    expect(lastMonth).toEqual({ label: 'Last month', from: '2025-12-01', to: '2025-12-31' });
  });
});

describe('filterChips', () => {
  test('shows no chip when no filter is set', () => {
    expect(filterChips(searchValues({}), LISTS, formatDate)).toEqual([]);
  });

  test('names the Account, Payee, Category and Tag a filter picks', () => {
    const values = searchValues({
      accountId: 'acc-1',
      payeeId: 'pay-1',
      categoryId: 'cat-1',
      tagId: 'tag-1',
    });

    const labels = filterChips(values, LISTS, formatDate).map((chip) => chip.label);

    expect(labels).toEqual(['Private', 'Migros', 'Groceries', '#holiday']);
  });

  test('names the Category group a filter picks, its chip clearing it', () => {
    const chips = filterChips(searchValues({ groupId: 'grp-1' }), LISTS, formatDate);

    expect(chips).toEqual([{ label: 'Food', href: '/transactions' }]);
  });

  test('gives each chip the list without that filter, keeping the others', () => {
    const values = searchValues({ text: 'coop', accountId: 'acc-1' });

    const chips = filterChips(values, LISTS, formatDate);

    expect(chips).toEqual([
      { label: '“coop”', href: '/transactions?accountId=acc-1' },
      { label: 'Private', href: '/transactions?text=coop' },
    ]);
  });

  test('shows the dates as one chip that drops both ends', () => {
    const values = searchValues({ from: '2026-10-01', to: '2026-10-31', status: 'manual' });

    const chips = filterChips(values, LISTS, formatDate);

    expect(chips[0]).toEqual({
      label: '[2026-10-01] – [2026-10-31]',
      href: '/transactions?status=manual',
    });
  });

  test('shows no chip for dates a lit preset already shows', () => {
    const presets = datePresets('2026-12-07');
    const lastMonth = searchValues({ from: '2026-11-01', to: '2026-11-30', accountId: 'acc-1' });
    const custom = searchValues({ from: '2026-11-02', to: '2026-11-30' });

    expect(filterChips(lastMonth, LISTS, formatDate, presets).map((c) => c.label)).toEqual([
      'Private',
    ]);
    expect(filterChips(custom, LISTS, formatDate, presets)[0]?.label).toBe(
      '[2026-11-02] – [2026-11-30]',
    );
  });

  test('shows an open-ended date range from its one end', () => {
    expect(filterChips(searchValues({ from: '2026-10-01' }), LISTS, formatDate)[0]?.label).toBe(
      'From [2026-10-01]',
    );
    expect(filterChips(searchValues({ to: '2026-10-31' }), LISTS, formatDate)[0]?.label).toBe(
      'Until [2026-10-31]',
    );
  });

  test('labels the flags, kinds and amounts in words', () => {
    const values = searchValues({
      groupType: 'expense',
      status: 'imported',
      direction: 'out',
      amountMin: '50',
      amountMax: '100',
      transfer: 'exclude',
      unclassified: 'true',
      fxRate: 'missing',
    });

    const labels = filterChips(values, LISTS, formatDate).map((chip) => chip.label);

    expect(labels).toEqual([
      'Expense',
      'Imported',
      'Money out',
      'Amount ≥ 50',
      'Amount ≤ 100',
      'No Transfers',
      'Unclassified',
      'No FX rate yet',
    ]);
  });

  test('names a filter on something no longer listed as unknown', () => {
    const labels = filterChips(searchValues({ accountId: 'gone' }), LISTS, formatDate).map(
      (chip) => chip.label,
    );

    expect(labels).toEqual(['Unknown Account']);
  });
});

describe('moreFiltersCount', () => {
  test('counts the filters only the panel shows: not the text search, nor the dates', () => {
    const values = searchValues({
      text: 'coop',
      from: '2026-11-01',
      to: '2026-11-30',
      accountId: 'acc-1',
      direction: 'out',
    });

    expect(moreFiltersCount(values)).toBe(2);
    expect(moreFiltersCount(searchValues({ from: '2026-11-01' }))).toBe(0);
  });

  test('leaves out the Category group, which only its chip shows', () => {
    expect(moreFiltersCount(searchValues({ groupId: 'grp-1' }))).toBe(0);
  });
});

describe('pageNumbers', () => {
  test('lists every page when there are few', () => {
    expect(pageNumbers(2, 4)).toEqual([1, 2, 3, 4]);
  });

  test('keeps the first, the last and the current page with its neighbours, gaps between', () => {
    expect(pageNumbers(9, 17)).toEqual([1, 'gap', 8, 9, 10, 'gap', 17]);
  });

  test('leaves no gap where only one page would be skipped', () => {
    expect(pageNumbers(3, 17)).toEqual([1, 2, 3, 4, 'gap', 17]);
    expect(pageNumbers(4, 17)).toEqual([1, 2, 3, 4, 5, 'gap', 17]);
  });

  test('lists nothing for a single page', () => {
    expect(pageNumbers(1, 1)).toEqual([]);
  });
});
