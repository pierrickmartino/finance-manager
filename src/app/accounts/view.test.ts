import { describe, expect, test } from 'vitest';
import {
  accountKindOf,
  accountsHref,
  balanceDates,
  filterByKind,
  filtersHref,
  groupByBank,
  invalidDateMessage,
  isFoldedArchived,
  isFutureDate,
  isOpenOn,
  rowsWithoutRate,
  selectAccount,
  netWorthNote,
  totalChfMinor,
  totalLabel,
  type BalanceRow,
} from './view';

function row(
  id: string,
  extra: Partial<BalanceRow['account']> = {},
  chf: number | null = 100,
  on: Partial<Pick<BalanceRow, 'date' | 'snapshotDate' | 'balanceMinor'>> = {},
): BalanceRow {
  return {
    account: { id, bankName: 'UBS', archivedAt: null, openingDate: '2026-01-01', ...extra },
    date: '2026-06-30',
    snapshotDate: null,
    balanceMinor: chf ?? 100,
    ...on,
    chf: chf === null ? null : { amountMinor: chf },
  };
}

describe('accountsHref', () => {
  test('is the bare path with nothing selected and no date', () => {
    expect(accountsHref({})).toBe('/accounts');
  });

  test('keeps the selected Account and the date', () => {
    expect(accountsHref({ account: 'a1', date: '2026-03-31' })).toBe(
      '/accounts?account=a1&date=2026-03-31',
    );
  });

  test('keeps the Account kind it is narrowed to', () => {
    expect(accountsHref({ date: '2025-02-28', kind: 'loan' })).toBe(
      '/accounts?date=2025-02-28&kind=loan',
    );
    expect(accountsHref({ account: 'a1', kind: '3a' })).toBe('/accounts?account=a1&kind=3a');
  });
});

describe('accountKindOf', () => {
  test('reads a known Account kind from the URL', () => {
    expect(accountKindOf('savings')).toBe('savings');
    expect(accountKindOf('3a')).toBe('3a');
    expect(accountKindOf('credit_card')).toBe('credit_card');
  });

  test('is null for no kind or one it does not know', () => {
    expect(accountKindOf(undefined)).toBeNull();
    expect(accountKindOf('')).toBeNull();
    expect(accountKindOf('shares')).toBeNull();
  });
});

describe('filterByKind', () => {
  const rows = [
    { account: { id: 'a1', kind: 'current' as const } },
    { account: { id: 'a2', kind: 'loan' as const } },
    { account: { id: 'a3', kind: 'current' as const } },
    { account: { id: 'a4', kind: 'credit_card' as const } },
  ];

  test('keeps only the Accounts of the kind', () => {
    expect(filterByKind(rows, 'current').map((r) => r.account.id)).toEqual(['a1', 'a3']);
    expect(filterByKind(rows, 'credit_card').map((r) => r.account.id)).toEqual(['a4']);
    expect(filterByKind(rows, 'savings')).toEqual([]);
  });

  test('keeps every Account with no kind', () => {
    expect(filterByKind(rows, null)).toEqual(rows);
  });
});

describe('selectAccount', () => {
  const rows = [row('a1'), row('a2')];

  test('picks the Account the URL names', () => {
    expect(selectAccount(rows, 'a2')).toBe(rows[1]);
  });

  test('falls back to the first Account on a missing or unknown id', () => {
    expect(selectAccount(rows, undefined)).toBe(rows[0]);
    expect(selectAccount(rows, 'gone')).toBe(rows[0]);
  });

  test('selects nothing when there are no Accounts', () => {
    expect(selectAccount([], undefined)).toBeNull();
    expect(selectAccount([], 'a1')).toBeNull();
  });
});

describe('groupByBank', () => {
  test('groups by Bank in listing order', () => {
    const rows = [
      row('a1', { bankName: 'UBS' }),
      row('a2', { bankName: 'BCGE' }),
      row('a3', { bankName: 'UBS' }),
    ];
    expect(groupByBank(rows)).toEqual([
      { bankName: 'UBS', rows: [rows[0], rows[2]] },
      { bankName: 'BCGE', rows: [rows[1]] },
    ]);
  });
});

describe('totalChfMinor', () => {
  test('sums the Accounts and counts those without an FX rate, as Net worth does', () => {
    const rows = [
      row('a1', {}, 1_000),
      row('a2', {}, -400),
      row('a3', {}, null),
      row('a4', { archivedAt: new Date('2026-01-01') }, 0),
    ];
    expect(totalChfMinor(rows)).toEqual({ amountMinor: 600, missingRates: 1, counted: 2 });
  });

  test('counts an archived Account while it still holds money', () => {
    const archived = { archivedAt: new Date('2026-01-01') };
    expect(totalChfMinor([row('a1', archived, 5_000)])).toEqual({
      amountMinor: 5_000,
      missingRates: 0,
      counted: 1,
    });
    expect(totalChfMinor([row('a1', archived, null, { balanceMinor: 0 })])).toEqual({
      amountMinor: 0,
      missingRates: 0,
      counted: 0,
    });
  });

  test('needs no FX rate for a zero balance', () => {
    expect(totalChfMinor([row('a1', {}, null, { balanceMinor: 0 })])).toEqual({
      amountMinor: 0,
      missingRates: 0,
      counted: 1,
    });
  });

  test('leaves out Accounts not open yet on the date, without counting them as missing a rate', () => {
    const rows = [
      row('a1', {}, 1_000),
      row('a2', { openingDate: '2027-01-01' }, 0),
      row('a3', { openingDate: '2027-01-01' }, null),
    ];
    expect(totalChfMinor(rows)).toEqual({ amountMinor: 1_000, missingRates: 0, counted: 1 });
  });

  test('counts nothing when no Account could be summed', () => {
    expect(totalChfMinor([row('a1', {}, null)])).toEqual({
      amountMinor: 0,
      missingRates: 1,
      counted: 0,
    });
    expect(totalChfMinor([row('a1', { openingDate: '2027-01-01' }, 0)])).toEqual({
      amountMinor: 0,
      missingRates: 0,
      counted: 0,
    });
  });

  test('adds each Real Estate and Life policy listed under the Accounts, as Net worth does', () => {
    const valued = [{ valueMinor: 900_000 }, { valueMinor: 0 }];

    expect(totalChfMinor([row('a1', {}, 1_000), row('a2', {}, null)], valued)).toEqual({
      amountMinor: 901_000,
      missingRates: 1,
      counted: 3,
    });
  });

  test('sums Real Estate even before any Account was open', () => {
    const notYetOpen = row('a1', { openingDate: '2027-01-01' }, 0);

    expect(totalChfMinor([notYetOpen], [{ valueMinor: 500_000 }])).toEqual({
      amountMinor: 500_000,
      missingRates: 0,
      counted: 1,
    });
  });
});

describe('netWorthNote', () => {
  test('names what the total counts beside the Accounts', () => {
    const line = [{ valueMinor: 1 }];

    expect(netWorthNote([], [])).toBe('Every Account in CHF; a loan counts against it.');
    expect(netWorthNote(line, [])).toBe(
      'Every Account and Real Estate in CHF; a loan counts against it.',
    );
    expect(netWorthNote([], line)).toBe(
      'Every Account and Life policy in CHF; a loan counts against it.',
    );
    expect(netWorthNote(line, line)).toBe(
      'Every Account, Real Estate and Life policy in CHF; a loan counts against it.',
    );
  });
});

describe('isOpenOn', () => {
  test('is open from its opening date on, that day included', () => {
    expect(isOpenOn(row('a1', { openingDate: '2026-06-30' }))).toBe(true);
    expect(isOpenOn(row('a1', { openingDate: '2026-01-01' }))).toBe(true);
  });

  test('is not open yet before its opening date', () => {
    expect(isOpenOn(row('a1', { openingDate: '2026-07-01' }))).toBe(false);
  });

  test('is open on any date when it has no opening date', () => {
    expect(isOpenOn(row('a1', { openingDate: null }))).toBe(true);
  });

  test('is open when a Balance snapshot gives its balance, even before the opening date', () => {
    expect(
      isOpenOn(row('a1', { openingDate: '2027-01-01' }, 100, { snapshotDate: '2026-05-31' })),
    ).toBe(true);
  });
});

describe('isFutureDate', () => {
  test('is true only for a valid date after today', () => {
    expect(isFutureDate('2026-12-08', '2026-12-07')).toBe(true);
    expect(isFutureDate('2026-12-07', '2026-12-07')).toBe(false);
    expect(isFutureDate('2025-06-30', '2026-12-07')).toBe(false);
  });

  test('is false for no date or one that is not a date', () => {
    expect(isFutureDate('', '2026-12-07')).toBe(false);
    expect(isFutureDate('garbage', '2026-12-07')).toBe(false);
    expect(isFutureDate('2026-13-45', '2026-12-07')).toBe(false);
  });
});

describe('balanceDates', () => {
  test('are the end of the previous year, then 90 and 30 days back', () => {
    expect(balanceDates('2026-03-15')).toEqual([
      { label: 'End of last year', date: '2025-12-31' },
      { label: '90 days earlier', date: '2025-12-15' },
      { label: '30 days earlier', date: '2026-02-13' },
    ]);
  });
});

describe('totalLabel', () => {
  test('is Net worth for every kind', () => {
    expect(totalLabel(null)).toBe('Net worth');
  });

  test('names the kind the list is narrowed to, in sentence case', () => {
    expect(totalLabel('savings')).toBe('Total of savings Accounts');
    expect(totalLabel('credit_card')).toBe('Total of credit card Accounts');
    expect(totalLabel('3a')).toBe('Total of 3a Accounts');
  });
});

describe('invalidDateMessage', () => {
  test("quotes what was asked for and says today's balances are shown", () => {
    expect(invalidDateMessage('garbage')).toBe(
      "“garbage” isn't a date, so these are today's balances.",
    );
  });

  test('shortens a long value', () => {
    expect(invalidDateMessage('x'.repeat(50))).toBe(
      `“${'x'.repeat(20)}…” isn't a date, so these are today's balances.`,
    );
  });
});

describe('filtersHref', () => {
  const today = '2026-12-07';

  test('keeps the selected Account, a chosen date and the kind', () => {
    expect(filtersHref({ account: 'a1', date: '2025-06-30', kind: 'loan' }, today)).toBe(
      '/accounts?account=a1&date=2025-06-30&kind=loan',
    );
  });

  test('leaves today, and every kind, out of the URL', () => {
    expect(filtersHref({ account: undefined, date: today, kind: '' }, today)).toBe('/accounts');
  });

  test('drops a kind it does not know', () => {
    expect(filtersHref({ account: undefined, date: '', kind: 'shares' }, today)).toBe('/accounts');
  });
});

describe('selectAccount remembers the last selection', () => {
  const rows = [row('a1'), row('a2')];

  test('falls back to the remembered Account when the URL names none', () => {
    expect(selectAccount(rows, undefined, 'a2')).toBe(rows[1]);
  });

  test('prefers the URL over the remembered Account', () => {
    expect(selectAccount(rows, 'a1', 'a2')).toBe(rows[0]);
  });

  test('ignores a remembered Account that is no longer listed', () => {
    expect(selectAccount(rows, undefined, 'gone')).toBe(rows[0]);
  });
});

describe('rowsWithoutRate', () => {
  test('names the open Accounts holding money without an FX rate', () => {
    const missing = row('eur', {}, null, { balanceMinor: 500 });
    expect(rowsWithoutRate([row('chf'), missing])).toEqual([missing]);
  });

  test('leaves out a zero balance and an Account not open yet, as the total does', () => {
    const empty = row('zero', {}, null, { balanceMinor: 0 });
    const notOpen = row('later', { openingDate: '2026-12-01' }, null, { balanceMinor: 500 });
    expect(rowsWithoutRate([empty, notOpen])).toEqual([]);
  });

  test('counts as many rows as totalChfMinor leaves out', () => {
    const rows = [row('a'), row('b', {}, null, { balanceMinor: 7 }), row('c', {}, null)];
    expect(rowsWithoutRate(rows)).toHaveLength(totalChfMinor(rows).missingRates);
  });
});

describe('isFoldedArchived', () => {
  test('folds an archived Account that holds nothing', () => {
    expect(isFoldedArchived(row('a', { archivedAt: new Date() }, 0, { balanceMinor: 0 }))).toBe(
      true,
    );
  });

  test('keeps an archived Account that still holds money, and any active one', () => {
    expect(isFoldedArchived(row('a', { archivedAt: new Date() }))).toBe(false);
    expect(isFoldedArchived(row('b', {}, 0, { balanceMinor: 0 }))).toBe(false);
  });
});
