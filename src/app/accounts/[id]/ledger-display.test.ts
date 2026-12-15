import { describe, expect, test } from 'vitest';
import type { LedgerMonth, LedgerRow } from '@/server/services/accounts/ledger';
import {
  accountOpeningMinor,
  classificationText,
  foldQuietMonths,
  monthNote,
  showsMoneyInOut,
} from './ledger-display';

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

describe('foldQuietMonths', () => {
  const row: LedgerRow = {
    kind: 'snapshot',
    id: 's',
    date: '2025-10-31',
    amountMinor: 0,
    balanceAfterMinor: 0,
  };
  const month = (key: string, rows: LedgerRow[] = []): LedgerMonth => ({
    key,
    period: { from: `${key}-01`, to: `${key}-28` },
    isPartialStart: false,
    isToDate: false,
    moneyInMinor: 0,
    moneyOutMinor: 0,
    closing: { date: `${key}-28`, balanceMinor: 0 },
    rows,
  });

  test('keeps months with rows as they are', () => {
    const october = month('2025-10', [row]);
    expect(foldQuietMonths([october])).toEqual([{ kind: 'month', month: october }]);
  });

  test('folds a run of months without rows into one, between months with rows', () => {
    const [sep, oct, nov, dec] = [
      month('2025-09', [row]),
      month('2025-10'),
      month('2025-11'),
      month('2025-12', [row]),
    ];
    expect(foldQuietMonths([sep, oct, nov, dec])).toEqual([
      { kind: 'month', month: sep },
      { kind: 'quiet', first: oct, last: nov },
      { kind: 'month', month: dec },
    ]);
  });

  test('folds a single month without rows on its own', () => {
    const quiet = month('2025-10');
    expect(foldQuietMonths([quiet])).toEqual([{ kind: 'quiet', first: quiet, last: quiet }]);
  });
});

describe('accountOpeningMinor', () => {
  test("gives the Account's opening balance when its row is among the rows", () => {
    const rows: LedgerRow[] = [
      {
        kind: 'accountOpening',
        date: '2025-10-01',
        amountMinor: 845_035,
        balanceAfterMinor: 845_035,
      },
    ];
    expect(accountOpeningMinor(rows)).toBe(845_035);
  });

  test('gives null when the Account opened before the rows', () => {
    expect(accountOpeningMinor([])).toBeNull();
  });
});
