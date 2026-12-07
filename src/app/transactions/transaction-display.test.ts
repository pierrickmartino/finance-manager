import { describe, expect, test } from 'vitest';
import { isAccountNameShown, rowDescription, transactionName } from './transaction-display';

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

describe('transactionName', () => {
  const imported = {
    payee: null,
    counterpartyName: 'CARTE X1234 10/11 PHARMACIE DE L',
    rawDescription: 'CARTE X1234 10/11 PHARMACIE DE LA FONTAINE ANNEMASSE',
    isManual: false,
  };

  test('names a Transaction by its Payee', () => {
    expect(transactionName({ ...imported, payee: { id: 'p', name: 'Pharmacie' } })).toBe(
      'Pharmacie',
    );
  });

  test("names an imported Transaction without a Payee by the bank's text, made readable", () => {
    expect(transactionName(imported)).toBe('Pharmacie de la Fontaine Annemasse');
  });

  test('names a Manual transaction by its text as typed', () => {
    const manual = { payee: null, counterpartyName: null, rawDescription: 'CASH FOR MARKET' };

    expect(transactionName({ ...manual, isManual: true })).toBe('CASH FOR MARKET');
  });

  test('says when there is no text at all', () => {
    const blank = { payee: null, counterpartyName: null, rawDescription: '', isManual: false };

    expect(transactionName(blank)).toBe('(no description)');
  });
});
