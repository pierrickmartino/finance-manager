import { describe, expect, test } from 'vitest';
import type { AccountKind } from '@/lib/accounts/kinds';
import { heldMinor, loansMinor, skylineOf, type SkylineRow } from './skyline';

function row(
  id: string,
  chfMinor: number | null,
  kind: AccountKind = 'current',
  extra: Partial<SkylineRow['account']> = {},
): SkylineRow {
  return {
    account: {
      id,
      bankId: 'bank',
      bankName: 'Bank',
      currency: 'CHF',
      archivedAt: null,
      openingDate: null,
      kind,
      ...extra,
    },
    date: '2026-06-30',
    snapshotDate: null,
    balanceMinor: chfMinor ?? 100,
    chf: chfMinor === null ? null : { amountMinor: chfMinor },
  };
}

const NO_LOANS = { hasLoans: false };

describe('skylineOf', () => {
  test('stacks what is held up from the zero line, the largest against it', () => {
    const { zero, columns } = skylineOf([[row('small', 25), row('large', 75)]], NO_LOANS);

    expect(zero).toBe(100);
    expect(columns).toEqual([
      [
        { accountId: 'large', top: 25, height: 75, isOwed: false, rank: 0 },
        { accountId: 'small', top: 0, height: 25, isOwed: false, rank: 1 },
      ],
    ]);
  });

  test('hangs what is owed below the zero line, every Bank at one scale', () => {
    const { zero, columns } = skylineOf(
      [[row('held', 80)], [row('card', -20, 'credit_card')]],
      NO_LOANS,
    );

    expect(zero).toBe(80);
    expect(columns[0]).toMatchObject([{ top: 0, height: 80 }]);
    expect(columns[1]).toMatchObject([{ top: 80, height: 20, isOwed: true }]);
  });

  test('draws loan Accounts only when asked for, rescaling to them', () => {
    const banks = [[row('held', 100), row('loan', -300, 'loan')]];

    expect(skylineOf(banks, NO_LOANS).columns[0]).toHaveLength(1);
    const drawn = skylineOf(banks, { hasLoans: true });
    expect(drawn.zero).toBe(25);
    expect(drawn.columns[0]).toMatchObject([{ height: 25 }, { top: 25, height: 75, isOwed: true }]);
  });

  test('leaves out what the total does not count', () => {
    const rows = [
      row('archived', 10, 'current', { archivedAt: new Date() }),
      row('unopened', 10, 'current', { openingDate: '2026-07-01' }),
      row('unrated', null),
      row('empty', 0),
    ];

    expect(skylineOf([rows], NO_LOANS)).toEqual({ zero: 100, columns: [[]] });
    expect(heldMinor(rows)).toBe(0);
  });
});

test('heldMinor and loansMinor each read one side', () => {
  const rows = [row('a', 70), row('card', -5, 'credit_card'), row('loan', -300, 'loan')];

  expect(heldMinor(rows)).toBe(70);
  expect(loansMinor(rows)).toBe(-300);
  expect(loansMinor([row('a', 70)])).toBe(0);
});
