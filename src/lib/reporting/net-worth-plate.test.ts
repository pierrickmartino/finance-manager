import { describe, expect, it } from 'vitest';
import type { AccountKind } from '@/server/services/accounts/input';
import type { NetWorthBand } from './net-worth-card';
import { netWorthPlate } from './net-worth-plate';
import type { PeriodValue } from './period-values';

const money = (minor: number) => `CHF ${minor / 100}`;

const LABELS = ['Jan 2025', 'Feb 2025', 'Mar 2025'];
const DATES = ['2025-01-31', '2025-02-28', '2025-03-12'];

/** A point per month, the last one running, each opening the Accounts (of `kind`) as of its date. */
const pointsOf = (values: number[], kind?: AccountKind): PeriodValue[] =>
  values.map((value, i) => ({
    label: LABELS[i]!,
    value,
    href: `/accounts?date=${DATES[i]}${kind ? `&kind=${kind}` : ''}`,
    isPartial: i === values.length - 1,
  }));

const band = (key: AccountKind, label: string, values: number[]): NetWorthBand => ({
  key,
  label,
  points: pointsOf(values, key),
});

const POINTS = pointsOf([900_00, 1100_00, 1250_00]);
const BANDS = [
  band('current', 'Current', [400_00, 0, 250_00]),
  band('savings', 'Savings', [800_00, 1300_00, 1300_00]),
  band('3a', '3a', [0, 0, 0]),
  band('loan', 'Loan', [-300_00, -200_00, -300_00]),
];

describe('netWorthPlate', () => {
  it('is headed by the month-end of a past point', () => {
    expect(netWorthPlate(POINTS, BANDS, 1, money).heading).toBe('Feb 2025');
  });

  it('is headed "Today" for the running point', () => {
    expect(netWorthPlate(POINTS, BANDS, 2, money).heading).toBe('Today');
  });

  it('lists Net worth, then each kind with a balance, loans negative, each opening its Accounts then', () => {
    expect(netWorthPlate(POINTS, BANDS, 0, money).rows).toEqual([
      { label: 'Net worth', value: 'CHF 900', href: '/accounts?date=2025-01-31' },
      { label: 'Current', value: 'CHF 400', href: '/accounts?date=2025-01-31&kind=current' },
      { label: 'Savings', value: 'CHF 800', href: '/accounts?date=2025-01-31&kind=savings' },
      { label: 'Loan', value: 'CHF -300', href: '/accounts?date=2025-01-31&kind=loan' },
    ]);
  });

  it('leaves out a kind with no balance at that point', () => {
    const labels = netWorthPlate(POINTS, BANDS, 1, money).rows.map((row) => row.label);

    expect(labels).toEqual(['Net worth', 'Savings', 'Loan']);
  });

  it('is Net worth alone without bands', () => {
    expect(netWorthPlate(POINTS, [], 1, money).rows).toEqual([
      { label: 'Net worth', value: 'CHF 1100', href: '/accounts?date=2025-02-28' },
    ]);
  });

  it('says its heading and rows in one sentence for the live region', () => {
    expect(netWorthPlate(POINTS, BANDS, 2, money).sentence).toBe(
      'Today: Net worth CHF 1250; Current CHF 250; Savings CHF 1300; Loan CHF -300',
    );
  });
});
