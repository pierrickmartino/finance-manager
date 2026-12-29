import { describe, expect, test } from 'vitest';
import { DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import { detailListOf, readDetailListOf } from './detail-list';

const { numberFormat } = DEFAULT_DISPLAY_SETTINGS;

describe('readDetailListOf', () => {
  test('reads a Ledger: back to it with the Transaction open, its Period kept', () => {
    const list = readDetailListOf({ ledger: 'a1', period: 'all-time' }, numberFormat);

    expect(list.ref).toEqual({
      kind: 'ledger',
      ledger: { accountId: 'a1', preset: 'all-time' },
    });
    expect([list.name, list.backLabel]).toEqual(['Ledger', 'Ledger']);
    expect(list.backHref('t1', null)).toBe('/accounts/a1?period=all-time&selected=t1');
    expect(list.detailHref('t2')).toBe('/transactions/t2?ledger=a1&period=all-time');
  });

  test('reads the Transactions list otherwise, its filters kept', () => {
    const list = readDetailListOf({ list: '1', text: 'coop' }, numberFormat);

    expect(list.ref.kind).toBe('transactions');
    expect([list.name, list.backLabel]).toEqual(['Transactions list', 'Transactions']);
    expect(list.detailHref('t2')).toBe('/transactions/t2?list=1&text=coop');
  });

  test('reads no list from a bare detail URL: back to the whole Transactions list', () => {
    const list = readDetailListOf({}, numberFormat);

    expect(list.ref).toEqual({ kind: 'transactions', values: null });
    expect(list.backHref('t1', null)).toBe('/transactions');
    expect(list.detailHref('t2')).toBe('/transactions/t2');
  });
});

describe('detailListOf', () => {
  test("returns after a delete to the list a Server Action was bound to, as its URL's would", () => {
    const ledger = detailListOf(
      { kind: 'ledger', ledger: { accountId: 'a1', preset: undefined } },
      numberFormat,
    );
    const place = { matches: true, position: 2, total: 3, previousId: 't1', nextId: 't3' };

    expect(ledger.afterDeleteHref(place)).toBe('/accounts/a1?selected=t3');
    expect(
      detailListOf({ kind: 'transactions', values: null }, numberFormat).afterDeleteHref(null),
    ).toBe('/transactions');
  });
});

describe('the way back of a list a figure opened', () => {
  const origin = { origin: 'financialHealth', originPeriod: 'rolling-90-days' };
  const ORIGIN = 'origin=financialHealth&originPeriod=rolling-90-days';

  test('stays in a Ledger, its Transactions and after a delete', () => {
    const list = readDetailListOf({ ledger: 'a1', period: 'all-time', ...origin }, numberFormat);

    expect(list.backHref('t1', null)).toBe(`/accounts/a1?period=all-time&selected=t1&${ORIGIN}`);
    expect(list.detailHref('t2')).toBe(`/transactions/t2?ledger=a1&period=all-time&${ORIGIN}`);
    expect(detailListOf(list.ref, numberFormat).afterDeleteHref(null)).toBe(
      `/accounts/a1?period=all-time&tile=ledger&${ORIGIN}`,
    );
  });

  test('stays in the Transactions list after a delete', () => {
    const list = readDetailListOf({ list: '1', text: 'coop', ...origin }, numberFormat);

    expect(detailListOf(list.ref, numberFormat).afterDeleteHref(null)).toBe(
      `/transactions?text=coop&${ORIGIN}`,
    );
  });
});
