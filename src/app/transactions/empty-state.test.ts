import { describe, expect, test } from 'vitest';
import { searchValues } from './search';
import { emptyState } from './empty-state';

const formatDate = (iso: string) => iso.split('-').reverse().join('.');
const base = { total: 0, page: 1, formatDate, withoutDates: null };

describe('emptyState', () => {
  test('with no filter, there are no Transactions yet: import a bank file', () => {
    expect(emptyState({ ...base, values: searchValues({}) })).toEqual({
      message: 'No Transactions yet. Import a bank file into an Account to see them here.',
      action: { label: 'Go to Accounts', href: '/accounts' },
    });
  });

  test('past the last page, offers the first', () => {
    const values = searchValues({ text: 'coop' });

    expect(emptyState({ ...base, values, total: 12, page: 4 })).toEqual({
      message: 'This page is past the end of the list.',
      action: { label: 'Go to page 1', href: '/transactions?text=coop' },
    });
  });

  test('past the last page of the whole list, still offers the first rather than an import', () => {
    expect(emptyState({ ...base, values: searchValues({}), total: 29, page: 99 })).toEqual({
      message: 'This page is past the end of the list.',
      action: { label: 'Go to page 1', href: '/transactions' },
    });
  });

  test('with dates that leave out what the other filters match, says when the latest is', () => {
    const values = searchValues({ from: '2026-09-08', to: '2026-12-06', accountId: 'ubs' });
    const state = emptyState({
      ...base,
      values,
      withoutDates: { total: 14, latest: '2025-11-14' },
    });

    expect(state).toEqual({
      message:
        'No Transactions between 08.09.2026 and 06.12.2026. Without these dates, 14 match, the latest on 14.11.2025.',
      action: { label: 'Show every date', href: '/transactions?accountId=ubs' },
    });
  });

  test('words an open-ended date range as from or until', () => {
    const latest = { total: 1, latest: '2025-11-14' };
    const from = emptyState({
      ...base,
      values: searchValues({ from: '2026-01-01' }),
      withoutDates: latest,
    });
    const until = emptyState({
      ...base,
      values: searchValues({ to: '2020-12-31' }),
      withoutDates: latest,
    });

    expect(from.message).toMatch(
      /^No Transactions from 01.01.2026 on\. Without these dates, 1 matches,/,
    );
    expect(until.message).toMatch(/^No Transactions until 31.12.2020\./);
  });

  test('with a search that matches nothing, offers to remove it', () => {
    const values = searchValues({ text: 'zzzqqq', accountId: 'ubs' });

    expect(emptyState({ ...base, values })).toEqual({
      message: 'Nothing matches “zzzqqq”.',
      action: { label: 'Remove the search', href: '/transactions?accountId=ubs' },
    });
  });

  test('with dates that match nothing even without them, falls back to the search or filters', () => {
    const values = searchValues({ from: '2026-01-01', text: 'zzz' });

    expect(emptyState({ ...base, values, withoutDates: { total: 0, latest: null } }).message).toBe(
      'Nothing matches “zzz”.',
    );
  });

  test('with other filters that match nothing, offers to clear them', () => {
    expect(emptyState({ ...base, values: searchValues({ unclassified: 'true' }) })).toEqual({
      message: 'No Transactions match these filters.',
      action: { label: 'Clear all filters', href: '/transactions' },
    });
  });
});
