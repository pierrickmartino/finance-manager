import { describe, expect, test } from 'vitest';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import type { HistoryEntry, JsonValue } from '@/server/services/history';
import {
  historyItemKey,
  type HistoryItem,
  type HistoryItems,
} from '@/server/services/history/items';
import { describeValue, historyItemHref, isTelling, itemName } from './describe';
import { fieldLabel } from './labels';

const fmt = createFormatter(DEFAULT_DISPLAY_SETTINGS);

const item = (name: string, more: Partial<HistoryItem> = {}): HistoryItem => ({
  name,
  date: null,
  currency: null,
  parentId: null,
  isDeleted: false,
  ...more,
});

const items: HistoryItems = {
  [historyItemKey('transaction', 't1')]: item('Migros', { currency: 'CHF' }),
  [historyItemKey('transaction', 't2')]: item('Savings', { currency: 'CHF' }),
  [historyItemKey('account', 'yen')]: item('Yen account', { currency: 'JPY' }),
  [historyItemKey('category', 'c1')]: item('Food › Groceries', { parentId: 'g1' }),
};

function valueOf(
  field: string,
  value: JsonValue,
  [entityType, entityId]: [HistoryEntry['entityType'], string] = ['transaction', 't1'],
): string {
  return describeValue(value, { entry: { entityType, entityId, field }, items, fmt });
}

describe('fieldLabel', () => {
  test('names a field in words, never as the code does', () => {
    expect(
      ['amountMinor', 'openingDate', 'lockedFields', 'groupId', 'notes'].map(fieldLabel),
    ).toEqual(['Amount', 'Opening date', 'Locked fields', 'Category group', 'Notes']);
  });
});

describe('describeValue', () => {
  test('writes amounts in the Currency of the item, and dates as Settings do', () => {
    expect(valueOf('amountMinor', -9735)).toBe('CHF -97.35');
    expect(valueOf('openingBalanceMinor', 50_000, ['account', 'yen'])).toBe("JPY 50'000");
    expect(valueOf('bookingDate', '2026-12-16')).toBe('16.12.2026');
    expect(valueOf('archivedAt', '2026-12-16T10:05:00Z')).toBe('16.12.2026 11:05');
  });

  test('names the item an id stands for, or says it is unknown', () => {
    expect(valueOf('accountId', 'yen')).toBe('Yen account');
    expect(valueOf('accountId', 'gone')).toBe('(unknown)');
    expect(valueOf('transferId', 'x1')).toBe('Linked');
  });

  test('reads coded values by their labels', () => {
    expect(valueOf('importFormat', 'ubs_csv')).toBe('UBS CSV');
    expect(valueOf('kind', 'credit_card')).toBe('Credit card');
    expect(valueOf('reconciliationStatus', 'ok')).toBe('Reconciled');
    expect(valueOf('enabled', false)).toBe('No');
    expect(valueOf('rateBasisPoints', 125)).toBe('1.25%');
    expect(valueOf('sort', 0)).toBe('1');
  });

  test('lists what a list holds, and says when it holds nothing', () => {
    expect(valueOf('lockedFields', [])).toBe('None');
    expect(valueOf('lockedFields', ['payee', 'category'])).toBe('Payee, Category');
    expect(valueOf('tags', ['holiday', 'work'])).toBe('holiday, work');
    expect(valueOf('notes', null)).toBe('—');
  });

  test('says a Split line by line', () => {
    expect(
      valueOf('split', [
        { amountMinor: -1000, category: 'Food › Groceries', tags: ['work'], note: 'Lunch' },
        { amountMinor: -500, category: null, transferId: 'x1', tags: [], note: null },
      ]),
    ).toBe('CHF -10.00 Food › Groceries · #work · Lunch; CHF -5.00 Transfer');
  });

  test("says a Transfer's sides and a Rule in words", () => {
    expect(
      valueOf('sides', [
        { kind: 'transaction', id: 't1' },
        { kind: 'transaction', id: 't2' },
      ]),
    ).toBe('Migros and Savings');
    expect(
      valueOf('conditions', [
        { type: 'text', field: 'description', operator: 'contains', value: 'migros' },
        { type: 'account', accountIds: ['yen'] },
      ]),
    ).toBe('Description contains "migros"; Account is Yen account');
    expect(valueOf('actions', { payeeId: null, categoryId: 'c1', tagIds: [] })).toBe(
      'Category: Food › Groceries',
    );
  });
});

describe('isTelling', () => {
  const entry = (field: string, before: JsonValue, after: JsonValue) =>
    ({ field, before, after }) as HistoryEntry;

  test('leaves out the duplicate key and fields that hold nothing', () => {
    expect(isTelling(entry('fingerprint', null, 'abc'))).toBe(false);
    expect(isTelling(entry('lockedFields', null, []))).toBe(false);
    expect(isTelling(entry('isManual', null, false))).toBe(false);
    expect(isTelling(entry('lockedFields', ['payee'], []))).toBe(true);
    expect(isTelling(entry('notes', null, 'Lunch'))).toBe(true);
  });
});

describe('an item', () => {
  test('goes by its name, with the day that tells it from its siblings', () => {
    expect(itemName(item('Yen account', { date: '2025-03-31' }), fmt)).toBe(
      'Yen account · 31.03.2025',
    );
    expect(itemName(undefined, fmt)).toBeNull();
  });

  test('opens where it is shown, unless deleted', () => {
    expect(historyItemHref('category', 'c1', item('Groceries', { parentId: 'g1' }))).toBe(
      '/categories?group=g1&category=c1',
    );
    expect(historyItemHref('valuation', 'v1', item('Flat', { parentId: 'r1' }))).toBe(
      '/mortgages/real-estate/r1',
    );
    expect(historyItemHref('payee', 'p1', item('Migros', { isDeleted: true }))).toBeNull();
  });
});
