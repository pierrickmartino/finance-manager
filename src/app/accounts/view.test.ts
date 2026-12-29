import { describe, expect, test } from 'vitest';
import { presetPeriod, unpinnedPage } from '@/lib/analytics/period';
import {
  accountKindOf,
  accountsHref,
  filterByKind,
  filtersHref,
  invalidDateMessage,
  isFutureDate,
  netWorthNote,
  pickedSince,
  shownDate,
  totalLabel,
} from './view';

describe('accountsHref', () => {
  test('is the bare path with no date', () => {
    expect(accountsHref({})).toBe('/accounts');
  });

  test('keeps the date and the one it is compared with', () => {
    expect(accountsHref({ date: '2026-03-31', since: '2025-06-30' })).toBe(
      '/accounts?date=2026-03-31&since=2025-06-30',
    );
  });

  test('keeps the Account kind it is narrowed to', () => {
    expect(accountsHref({ date: '2025-02-28', kind: 'loan' })).toBe(
      '/accounts?date=2025-02-28&kind=loan',
    );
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

describe('shownDate', () => {
  const today = '2026-12-07';

  test('is the requested date, today included', () => {
    expect(shownDate('2025-06-30', today)).toBe('2025-06-30');
    expect(shownDate(today, today)).toBe(today);
  });

  test('is today for no date, one that is no date, and one still to come', () => {
    for (const requested of ['', 'garbage', '2025-02-30', '0000-01-01', '2027-01-01']) {
      expect(shownDate(requested, today)).toBe(today);
    }
  });
});

describe('pickedSince', () => {
  test('is the date asked for, up to the one shown, where both handles may stand', () => {
    expect(pickedSince('2025-01-31', '2025-06-30')).toBe('2025-01-31');
    expect(pickedSince('2025-06-30', '2025-06-30')).toBe('2025-06-30');
  });

  test('is none otherwise', () => {
    for (const requested of [undefined, '', 'garbage', '2025-07-01']) {
      expect(pickedSince(requested, '2025-06-30')).toBeNull();
    }
  });
});

describe('filtersHref', () => {
  const today = '2026-12-07';

  test('keeps a chosen date, the compared one and the kind', () => {
    expect(filtersHref({ date: '2025-06-30', since: '2025-01-31', kind: 'loan' }, today)).toBe(
      '/accounts?date=2025-06-30&since=2025-01-31&kind=loan',
    );
  });

  test('leaves today, and every kind, out of the URL', () => {
    expect(filtersHref({ date: today, since: '', kind: '' }, today)).toBe('/accounts');
  });

  test('drops a kind it does not know', () => {
    expect(filtersHref({ date: '', since: '', kind: 'shares' }, today)).toBe('/accounts');
  });
});

test('filtersHref keeps the way back to the page whose figure opened the list', () => {
  const origin = { kind: 'analytics', page: unpinnedPage(presetPeriod('year-to-date')) } as const;

  expect(filtersHref({ date: '', since: '', kind: 'loan', origin }, '2026-01-31')).toBe(
    '/accounts?kind=loan&origin=analytics&originPeriod=year-to-date',
  );
});
