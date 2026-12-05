import { describe, expect, test } from 'vitest';
import { classificationText, showsMoneyInOut } from './ledger-display';

describe('classificationText', () => {
  test('names the Category', () => {
    expect(classificationText({ kind: 'category', name: 'Groceries' })).toBe('Groceries');
  });

  test('gives a Split with its number of lines', () => {
    expect(classificationText({ kind: 'split', lineCount: 3 })).toBe('Split (3)');
  });

  test('names the other Account of a Transfer side, to or from it', () => {
    expect(classificationText({ kind: 'transfer', direction: 'to', accountName: 'Savings' })).toBe(
      'Transfer · to Savings',
    );
    expect(
      classificationText({ kind: 'transfer', direction: 'from', accountName: 'Savings' }),
    ).toBe('Transfer · from Savings');
  });

  test('says Unclassified', () => {
    expect(classificationText({ kind: 'unclassified' })).toBe('Unclassified');
  });
});

describe('showsMoneyInOut', () => {
  test('shows money in and out for a Ledger of Transactions', () => {
    expect(showsMoneyInOut('transactions')).toBe(true);
  });

  test('shows balances alone for a snapshot-only or empty Ledger', () => {
    expect(showsMoneyInOut('snapshots')).toBe(false);
    expect(showsMoneyInOut('empty')).toBe(false);
  });
});
