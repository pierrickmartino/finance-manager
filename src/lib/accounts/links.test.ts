import { describe, expect, test } from 'vitest';
import { accountHref, accountTabOf, ledgerPresetOf, ledgerTransactionsHref } from './links';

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

  test('drops the Period on the Manage tab', () => {
    expect(accountHref('a1', { tab: 'manage', period: 'all-time' })).toBe(
      '/accounts/a1?tab=manage',
    );
  });
});

describe('ledgerTransactionsHref', () => {
  test("opens the Transactions list filtered to the Account and the Period's dates", () => {
    expect(ledgerTransactionsHref('a1', { from: '2025-10-02', to: '2025-10-31' })).toBe(
      '/transactions?from=2025-10-02&to=2025-10-31&accountId=a1',
    );
  });
});
