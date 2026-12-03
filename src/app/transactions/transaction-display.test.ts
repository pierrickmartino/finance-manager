import { describe, expect, test } from 'vitest';
import { isAccountNameShown, rowDescription } from './transaction-display';

describe('isAccountNameShown', () => {
  test('hides the Account name when exactly one Account exists', () => {
    expect(isAccountNameShown({ accountCount: 1, accountFilter: '' })).toBe(false);
  });

  test('hides the Account name when the Account filter names one Account', () => {
    expect(isAccountNameShown({ accountCount: 3, accountFilter: 'acc-1' })).toBe(false);
  });

  test('shows the Account name with several Accounts and no Account filter', () => {
    expect(isAccountNameShown({ accountCount: 3, accountFilter: '' })).toBe(true);
  });
});

describe('rowDescription', () => {
  const payee = { id: 'pay-1', name: 'Netflix' };

  test('shows the raw bank description on a row named by its Payee', () => {
    const row = { payee, rawDescription: 'PAYPAL *NETFLIX 4029357733' };

    expect(rowDescription(row)).toBe('PAYPAL *NETFLIX 4029357733');
  });

  test('does not repeat the raw description on a row without a Payee', () => {
    const row = { payee: null, rawDescription: 'TWINT PAYMENT 0791234567' };

    expect(rowDescription(row)).toBeNull();
  });

  test('shows nothing when a row with a Payee has no raw description', () => {
    expect(rowDescription({ payee, rawDescription: '  ' })).toBeNull();
  });
});
