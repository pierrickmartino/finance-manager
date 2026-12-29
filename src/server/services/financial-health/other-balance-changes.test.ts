import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { dimensionOf } from '@/lib/financial-health/indicator';
import { seedEurRates } from '@test/support/fx';
import { openTestAccount } from '@test/support/tax';
import { seedTransactions } from '@test/support/transactions';
import { presetPeriod } from '@/lib/analytics/period';
import type { OtherBalanceCauses } from '@/lib/financial-health/wealth';
import type { Account } from '../accounts';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { linkTransfer, transactionSide } from '../transfers';

/**
 * What Other balance changes (GLOSSARY) are traced to. Today is 20 May 2025, and the Period the
 * last 90 days: 20 February to 20 May 2025, so it opens at the end of 19 February.
 */

const t = setupTestDatabase();

beforeEach(async () => {
  fixToday('2025-05-20');
  // A first Transaction, of nothing, long before the Period.
  const household = await openTestAccount(t.ctx, 'Household', { openingDate: '2023-01-01' });
  await seedTransactions(t.ctx.db, household, [{ bookingDate: '2024-01-01', amountMinor: 0 }]);
});
afterEach(() => {
  vi.useRealTimers();
});

type Fields = NonNullable<Parameters<typeof openTestAccount>[2]>;

const open = (name: string, fields: Fields = {}): Promise<Account> =>
  openTestAccount(t.ctx, name, { openingDate: '2023-01-01', ...fields });

async function snapshots(
  account: Account,
  balances: readonly (readonly [date: string, balanceMinor: number])[],
): Promise<void> {
  for (const [date, balanceMinor] of balances) {
    await recordBalanceSnapshot(t.ctx, { accountId: account.id, date, balanceMinor });
  }
}

/** A Transfer of one side to the other, each `[Account, date, amount]`. */
async function transfer(
  ...sides: readonly (readonly [account: Account, bookingDate: string, amountMinor: number])[]
): Promise<void> {
  const ids: string[] = [];
  for (const [account, bookingDate, amountMinor] of sides) {
    ids.push(...(await seedTransactions(t.ctx.db, account, [{ bookingDate, amountMinor }])));
  }
  await linkTransfer(t.ctx, { sides: [transactionSide(ids[0]!), transactionSide(ids[1]!)] });
}

/**
 * What Other balance changes are traced to over the Period, once they are seen to add up to the
 * Profit and loss's row.
 */
async function causesRead(): Promise<OtherBalanceCauses | null> {
  const health = await readHealth(t.ctx);
  const { rows } = await loadSection(t.ctx, presetPeriod('rolling-90-days'), 'profitAndLoss');
  const onAnalytics = rows.find(({ id }) => id === 'otherBalanceChanges')?.value ?? 0;
  const traced = dimensionOf(health, 'wealth').otherBalanceCauses;
  expect(indicatorOf(health, 'otherBalanceChanges').value).toEqual({
    unit: 'chf',
    amount: onAnalytics,
  });
  if (traced) {
    expect(traced.total).toBe(onAnalytics);
    expect(traced.causes.reduce((rest, { amount }) => rest - amount, traced.total)).toBe(
      traced.notTraced,
    );
  }
  return traced;
}

const EUR_RATES = [
  ['2025-02-19', '0.9400'],
  ['2025-03-10', '0.9500'],
  ['2025-05-20', '0.9700'],
] as const;

describe('Other balance changes', () => {
  it("are traced to a loan's Balance snapshots, opening its Account", async () => {
    const loan = await open('Loan', { kind: 'loan', openingBalanceMinor: -60_000_000 });
    await snapshots(loan, [
      ['2025-02-01', -59_950_000],
      ['2025-03-10', -59_900_000],
      ['2025-04-10', -59_850_000],
    ]);

    expect(await causesRead()).toEqual({
      total: 100_000,
      causes: [
        {
          kind: 'balanceSnapshots',
          accountName: 'Loan',
          amount: 100_000,
          href: `/accounts/${loan.id}?period=rolling-90-days&origin=financialHealth&originPeriod=rolling-90-days`,
        },
      ],
      notTraced: 0,
    });
  });

  it("are traced to a foreign loan's Balance snapshots at the FX rate of their day", async () => {
    await seedEurRates(t.ctx, EUR_RATES);
    const loan = await open('Prêt', {
      kind: 'loan',
      currency: 'EUR',
      openingBalanceMinor: -1_000_000,
    });
    await snapshots(loan, [['2025-03-10', -900_000]]);

    // EUR 1'000.00 repaid at 0.95; what the rates did to what is owed is the FX effect.
    expect(await causesRead()).toMatchObject({
      total: 95_000,
      causes: [{ kind: 'balanceSnapshots', accountName: 'Prêt', amount: 95_000 }],
      notTraced: 0,
    });
  });

  it('are traced to the opening balance of an Account opened within the Period', async () => {
    await seedEurRates(t.ctx, EUR_RATES);
    const openedWithin = { openingDate: '2025-03-10', openingBalanceMinor: 100_000 };
    const francs = await open('Francs', openedWithin);
    await open('Euros', { ...openedWithin, currency: 'EUR' });
    await open('Opened before', { openingDate: '2025-02-19', openingBalanceMinor: 100_000 });
    // Booked on the opening day: money in, not a part of the opening balance.
    await seedTransactions(t.ctx.db, francs, [{ bookingDate: '2025-03-10', amountMinor: 5_000 }]);

    expect(await causesRead()).toMatchObject({
      total: 195_000,
      causes: [
        { kind: 'openingBalance', accountName: 'Francs', amount: 100_000 },
        { kind: 'openingBalance', accountName: 'Euros', amount: 95_000 },
      ],
      notTraced: 0,
    });
  });

  it('count once a Balance snapshot dated on the opening day', async () => {
    const loan = await open('Loan', {
      kind: 'loan',
      openingDate: '2025-03-10',
      openingBalanceMinor: -500_000,
    });
    await snapshots(loan, [
      ['2025-03-10', -500_000],
      ['2025-04-10', -490_000],
    ]);

    expect(await causesRead()).toMatchObject({
      total: -490_000,
      causes: [
        { kind: 'openingBalance', accountName: 'Loan', amount: -500_000 },
        { kind: 'balanceSnapshots', accountName: 'Loan', amount: 10_000 },
      ],
      notTraced: 0,
    });
  });

  it('count once a Balance snapshot dated on the opening day of a foreign Account', async () => {
    await seedEurRates(t.ctx, EUR_RATES);
    const loan = await open('Prêt', {
      kind: 'loan',
      currency: 'EUR',
      openingDate: '2025-03-10',
      openingBalanceMinor: -500_000,
    });
    await snapshots(loan, [['2025-03-10', -500_000]]);

    // EUR 5'000.00 owed at 0.95.
    expect(await causesRead()).toMatchObject({
      total: -475_000,
      causes: [{ kind: 'openingBalance', accountName: 'Prêt', amount: -475_000 }],
      notTraced: 0,
    });
  });

  it('are traced to a Transfer whose other side is still to come', async () => {
    const [from, to] = [await open('Current'), await open('Savings')];
    await transfer([from, '2025-05-19', -100_000], [to, '2025-05-22', 100_000]);
    // Both sides within the Period: nothing is in transit.
    await transfer([from, '2025-03-01', -20_000], [to, '2025-03-04', 20_000]);

    expect(await causesRead()).toMatchObject({
      total: -100_000,
      causes: [{ kind: 'inTransit', accountName: 'Current', amount: -100_000 }],
      notTraced: 0,
    });
  });

  it('are traced to a Transfer that was in transit when the Period began', async () => {
    const [from, to] = [await open('Current'), await open('Savings')];
    await transfer([from, '2025-02-18', -100_000], [to, '2025-02-21', 100_000]);

    expect(await causesRead()).toMatchObject({
      total: 100_000,
      causes: [{ kind: 'inTransit', accountName: 'Savings', amount: 100_000 }],
      notTraced: 0,
    });
  });

  it('are traced to Transfers in transit between Currencies, at the FX rate of their day', async () => {
    await seedEurRates(t.ctx, [['2025-02-10', '0.9300'], ...EUR_RATES]);
    const francs = await open('Francs', { openingBalanceMinor: 1_000_000 });
    const euros = await open('Euros', { currency: 'EUR', openingBalanceMinor: 1_000_000 });
    // EUR 1'000.00 out at 0.93 arrives within the Period: what it gained since is the FX effect.
    await transfer([euros, '2025-02-18', -100_000], [francs, '2025-02-21', 94_500]);
    // EUR 500.00 out at 0.95 is still to arrive.
    await transfer([euros, '2025-03-10', -50_000], [francs, '2025-05-22', 48_000]);

    expect(await causesRead()).toMatchObject({
      total: 45_500,
      causes: [
        { kind: 'inTransit', accountName: 'Francs', amount: 93_000 },
        { kind: 'inTransit', accountName: 'Euros', amount: -47_500 },
      ],
      notTraced: 0,
    });
  });

  it('are traced to an Account whose first FX rate comes within the Period', async () => {
    await seedEurRates(t.ctx, [
      ['2025-03-10', '0.9500'],
      ['2025-05-20', '0.9700'],
    ]);
    const euros = await open('Euros', { currency: 'EUR', openingBalanceMinor: 100_000 });
    // Money in, at 0.95: Net cash flow, not the Account's coming into Net worth.
    await seedTransactions(t.ctx.db, euros, [{ bookingDate: '2025-04-10', amountMinor: 10_000 }]);

    // EUR 1'000.00 comes into Net worth at 0.95; its move to 0.97 since is the FX effect.
    expect(await causesRead()).toMatchObject({
      total: 95_000,
      causes: [{ kind: 'noFxRate', accountName: 'Euros', amount: 95_000 }],
      notTraced: 0,
    });
  });

  it('are traced to an Account with no FX rate that a Transfer goes to or comes from', async () => {
    const francs = await open('Francs', { openingBalanceMinor: 1_000_000 });
    const pounds = await open('Pounds', { currency: 'GBP', openingBalanceMinor: 1_000_000 });
    const dollars = await open('Dollars', { currency: 'USD', openingBalanceMinor: 1_000_000 });
    await transfer([francs, '2025-03-10', -100_000], [pounds, '2025-03-11', 90_000]);
    await transfer([dollars, '2025-02-18', -50_000], [francs, '2025-02-21', 45_000]);

    expect(await causesRead()).toMatchObject({
      total: -55_000,
      causes: [
        { kind: 'noFxRate', accountName: 'Pounds', amount: -100_000 },
        { kind: 'noFxRate', accountName: 'Dollars', amount: 45_000 },
      ],
      notTraced: 0,
    });
  });

  it('leave as not traced what none of these explains', async () => {
    const [from, to] = [await open('Current'), await open('Savings')];
    // CHF 5.00 kept on the way.
    await transfer([from, '2025-03-10', -100_000], [to, '2025-03-11', 99_500]);

    expect(await causesRead()).toEqual({ total: -500, causes: [], notTraced: -500 });
  });

  it('are traced to several causes at once, by kind, then the largest first', async () => {
    await seedEurRates(t.ctx, EUR_RATES);
    const loan = await open('Loan', { kind: 'loan', openingBalanceMinor: -50_000_000 });
    await snapshots(loan, [['2025-04-10', -49_900_000]]);
    const pret = await open('Prêt', {
      kind: 'loan',
      currency: 'EUR',
      openingBalanceMinor: -1_000_000,
    });
    await snapshots(pret, [['2025-03-10', -700_000]]);
    const savings = await open('Savings', {
      openingDate: '2025-04-01',
      openingBalanceMinor: 40_000,
    });
    const francs = await open('Francs', { openingBalanceMinor: 1_000_000 });
    const pounds = await open('Pounds', { currency: 'GBP' });
    await transfer([francs, '2025-03-10', -20_000], [pounds, '2025-03-11', 18_000]);
    await transfer([francs, '2025-05-19', -30_000], [savings, '2025-05-22', 30_000]);
    await transfer([francs, '2025-04-10', -10_000], [savings, '2025-04-11', 9_900]);

    expect(await causesRead()).toMatchObject({
      total: 374_900,
      causes: [
        { kind: 'openingBalance', accountName: 'Savings', amount: 40_000 },
        { kind: 'balanceSnapshots', accountName: 'Prêt', amount: 285_000 },
        { kind: 'balanceSnapshots', accountName: 'Loan', amount: 100_000 },
        { kind: 'noFxRate', accountName: 'Pounds', amount: -20_000 },
        { kind: 'inTransit', accountName: 'Francs', amount: -30_000 },
      ],
      notTraced: -100,
    });
  });

  it('are still told when they cancel out', async () => {
    const loan = await open('Loan', { kind: 'loan', openingBalanceMinor: -500_000 });
    await snapshots(loan, [['2025-04-10', -400_000]]);
    const francs = await open('Francs');
    const savings = await open('Savings');
    await transfer([francs, '2025-05-19', -100_000], [savings, '2025-05-22', 100_000]);

    expect(await causesRead()).toMatchObject({
      total: 0,
      causes: [
        { kind: 'balanceSnapshots', accountName: 'Loan', amount: 100_000 },
        { kind: 'inTransit', accountName: 'Francs', amount: -100_000 },
      ],
      notTraced: 0,
    });
  });

  it('have nothing to tell when nothing of the kind happened', async () => {
    expect(await causesRead()).toBeNull();
  });
});
