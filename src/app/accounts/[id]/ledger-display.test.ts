import { describe, expect, test } from 'vitest';
import { classificationText, monthNote, showsMoneyInOut } from './ledger-display';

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

describe('monthNote', () => {
  const month = (from: string, to: string, isPartialStart: boolean, isToDate: boolean) => ({
    period: { from, to },
    isPartialStart,
    isToDate,
  });

  test('says where a first month starting after the 1st starts', () => {
    expect(monthNote(month('2025-09-12', '2025-09-30', true, false))).toBe('from 12 Sep');
  });

  test('says a last month ending today is to date', () => {
    expect(monthNote(month('2025-11-01', '2025-11-10', false, true))).toBe('to date');
  });

  test('says both of a Period within one month', () => {
    expect(monthNote(month('2025-11-03', '2025-11-10', true, true))).toBe('from 3 Nov, to date');
  });

  test('says nothing of a whole month', () => {
    expect(monthNote(month('2025-10-01', '2025-10-31', false, false))).toBeNull();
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
