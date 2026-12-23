import { describe, expect, test } from 'vitest';
import {
  accountAddHref,
  accountHref,
  addAccountHref,
  accountTabOf,
  ledgerAfterDeleteHref,
  ledgerDetailHref,
  ledgerPresetOf,
  ledgerTransactionsHref,
  openTileOf,
  readLedgerList,
} from './links';

describe('accountTabOf', () => {
  test('opens the Ledger by default', () => {
    expect(accountTabOf(undefined)).toBe('ledger');
  });

  test('reads the Manage tab', () => {
    expect(accountTabOf('manage')).toBe('manage');
  });

  test('falls back to the Ledger for a tab it does not know, or a repeated one', () => {
    expect(accountTabOf('settings')).toBe('ledger');
    expect(accountTabOf(['manage', 'ledger'])).toBe('ledger');
  });
});

describe('accountHref', () => {
  test('is the bare Account page for the Ledger', () => {
    expect(accountHref('a1')).toBe('/accounts/a1');
    expect(accountHref('a1', { tab: 'ledger' })).toBe('/accounts/a1');
  });

  test('names the Manage tab', () => {
    expect(accountHref('a1', { tab: 'manage' })).toBe('/accounts/a1?tab=manage');
  });
});

describe('ledgerPresetOf', () => {
  test('reads a Period preset', () => {
    expect(ledgerPresetOf('rolling-90-days')).toBe('rolling-90-days');
  });

  test('reads none for a missing, unknown or repeated value, so the Ledger opens on its default', () => {
    expect(ledgerPresetOf(undefined)).toBeUndefined();
    expect(ledgerPresetOf('last-week')).toBeUndefined();
    expect(ledgerPresetOf(['all-time', 'rolling-30-days'])).toBeUndefined();
  });
});

describe('accountHref with a Period', () => {
  test('keeps the Ledger Period in its own parameter', () => {
    expect(accountHref('a1', { period: 'year-to-date' })).toBe('/accounts/a1?period=year-to-date');
  });

  test('carries the Period on the Manage tab, so returning to the Ledger keeps it', () => {
    expect(accountHref('a1', { tab: 'manage', period: 'all-time' })).toBe(
      '/accounts/a1?tab=manage&period=all-time',
    );
  });

  test('opens no Transaction drawer on the Manage tab', () => {
    expect(accountHref('a1', { tab: 'manage', selected: 't1' })).toBe('/accounts/a1?tab=manage');
  });
});

describe('accountHref with a selected Transaction', () => {
  test('opens it in the Transaction drawer over the Ledger, keeping the Period', () => {
    expect(accountHref('a1', { period: 'all-time', selected: 't1' })).toBe(
      '/accounts/a1?period=all-time&selected=t1',
    );
    expect(accountHref('a1', { selected: 't1' })).toBe('/accounts/a1?selected=t1');
  });
});

describe('accountHref with a tile', () => {
  test('names the open tile on the Ledger tab only', () => {
    expect(accountHref('a1', { tile: 'categories' })).toBe('/accounts/a1?tile=categories');
    expect(accountHref('a1', { tab: 'manage', tile: 'ledger' })).toBe('/accounts/a1?tab=manage');
  });

  test("leaves the Ledger's unsaid under a selected Transaction, which implies it", () => {
    expect(accountHref('a1', { tile: 'ledger', selected: 't1' })).toBe('/accounts/a1?selected=t1');
    expect(accountHref('a1', { tile: 'payees', selected: 't1' })).toBe(
      '/accounts/a1?tile=payees&selected=t1',
    );
  });
});

describe('openTileOf', () => {
  const read = (query: string) => openTileOf(new URLSearchParams(query));

  test('reads the named tile, none for a missing or unknown one', () => {
    expect(read('tile=payees&selected=t1')).toBe('payees');
    expect(read('')).toBeNull();
    expect(read('tile=weather')).toBeNull();
  });

  test('is the Ledger under a selected Transaction', () => {
    expect(read('selected=t1')).toBe('ledger');
  });
});

describe('ledgerDetailHref', () => {
  test('opens the Transaction detail carrying the Ledger as its list: the Account and the Period', () => {
    expect(ledgerDetailHref('t1', { accountId: 'a1', preset: 'year-to-date' })).toBe(
      '/transactions/t1?ledger=a1&period=year-to-date',
    );
  });
});

describe('readLedgerList', () => {
  test('reads the Ledger a Transaction detail was opened from', () => {
    expect(readLedgerList({ ledger: 'a1', period: 'rolling-90-days', list: '1' })).toEqual({
      accountId: 'a1',
      preset: 'rolling-90-days',
    });
  });

  test("reads no Period for an unknown one, so the Ledger's default applies", () => {
    expect(readLedgerList({ ledger: 'a1', period: 'last-week' })).toEqual({
      accountId: 'a1',
      preset: undefined,
    });
  });

  test('reads none without a single Ledger Account', () => {
    expect(readLedgerList({ list: '1' })).toBeNull();
    expect(readLedgerList({ ledger: '' })).toBeNull();
    expect(readLedgerList({ ledger: ['a1', 'a2'] })).toBeNull();
  });

  test('reads back what ledgerDetailHref writes', () => {
    const list = { accountId: 'a1', preset: 'all-time' } as const;
    const params = Object.fromEntries(
      new URL(ledgerDetailHref('t1', list), 'http://x').searchParams,
    );

    expect(readLedgerList(params)).toEqual(list);
  });
});

describe('ledgerAfterDeleteHref', () => {
  const list = { accountId: 'a1', preset: 'all-time' } as const;
  const place = { matches: true, position: 2, total: 3 };

  test("returns to the Ledger with the deleted Transaction's next neighbour open", () => {
    expect(ledgerAfterDeleteHref(list, { ...place, previousId: 't1', nextId: 't3' })).toBe(
      '/accounts/a1?period=all-time&selected=t3',
    );
  });

  test('opens the previous one after the last, and none once the Ledger is empty', () => {
    expect(ledgerAfterDeleteHref(list, { ...place, previousId: 't1', nextId: null })).toBe(
      '/accounts/a1?period=all-time&selected=t1',
    );
    expect(ledgerAfterDeleteHref(list, { ...place, previousId: null, nextId: null })).toBe(
      '/accounts/a1?period=all-time&tile=ledger',
    );
    expect(ledgerAfterDeleteHref(list, null)).toBe('/accounts/a1?period=all-time&tile=ledger');
  });
});

describe('ledgerTransactionsHref', () => {
  test("opens the Transactions list filtered to the Account and the Period's dates", () => {
    expect(ledgerTransactionsHref('a1', { from: '2025-10-02', to: '2025-10-31' })).toBe(
      '/transactions?from=2025-10-02&to=2025-10-31&accountId=a1',
    );
  });
});

describe('addAccountHref', () => {
  test('opens the Accounts page Add drawer', () => {
    expect(addAccountHref()).toBe('/accounts?add=account');
  });

  test('narrows the list to the kind the new Account starts as', () => {
    expect(addAccountHref('loan')).toBe('/accounts?kind=loan&add=account');
  });
});

describe('accountAddHref', () => {
  test('opens an Add drawer on the bare Account page', () => {
    expect(accountAddHref('a1', 'balance-snapshot')).toBe('/accounts/a1?add=balance-snapshot');
  });

  test('keeps the Ledger Period behind the drawer', () => {
    expect(accountAddHref('a1', 'manual-transaction', { period: 'all-time' })).toBe(
      '/accounts/a1?period=all-time&add=manual-transaction',
    );
  });
});

describe('accountHref with every Manual transaction', () => {
  test('asks for them on the Manage tab only', () => {
    expect(accountHref('a1', { tab: 'manage', showsAllManual: true })).toBe(
      '/accounts/a1?tab=manage&manual=all',
    );
    expect(accountHref('a1', { showsAllManual: true })).toBe('/accounts/a1');
  });
});
