import { describe, expect, test } from 'vitest';
import { accountHref, accountTabOf } from './links';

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
