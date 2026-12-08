import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedTransactions } from '@test/support/transactions';
import { presetPeriod } from '@/lib/analytics/period';
import { createAccount } from '../accounts';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import type { ProfitAndLossRow } from './profit-and-loss';

/**
 * The Profit and loss's change in Net worth (spec #421, ticket #422): Net worth at the Period's
 * end less Net worth at its start, the computed balances Net worth reads (ADR-0014).
 */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

const QUARTER_TO_DATE = presetPeriod('quarter-to-date');

const rowOf = (rows: readonly ProfitAndLossRow[], id: ProfitAndLossRow['id']) =>
  rows.find((row) => row.id === id);

/**
 * Today is 20 May 2025. Three Accounts open since 2024: UBS in CHF with 1,000.00, booking
 * 100.00 in on 10 January, 500.00 in on 10 April and 200.00 out on 2 May; a EUR savings Account
 * holding EUR 1,000.00 throughout, at 0.94 (31 Dec), 0.95 (19 Feb), 0.96 (31 Mar), 0.98 (30 Apr)
 * and 0.97 (20 May); and a CHF mortgage of 5,000.00 owed, tracked by Balance snapshots: 4,900.00
 * on 1 February, 4,800.00 on 15 April.
 *
 * Net worth: −3,060.00 at the end of 2024, −2,850.00 on 19 February, −2,840.00 on 31 March,
 * −2,220.00 on 30 April and −2,430.00 today.
 */
async function household(): Promise<void> {
  const bank = await createBank(t.ctx, { name: 'BCGE' });
  const base = { bankId: bank.id, importFormat: null, openingDate: '2024-01-01' };
  const ubs = await createAccount(t.ctx, {
    ...base,
    kind: 'current',
    name: 'UBS',
    currency: 'CHF',
    openingBalanceMinor: 100_000,
  });
  await createAccount(t.ctx, {
    ...base,
    kind: 'savings',
    name: 'Euros',
    currency: 'EUR',
    openingBalanceMinor: 100_000,
  });
  const loan = await createAccount(t.ctx, {
    ...base,
    kind: 'loan',
    name: 'Mortgage',
    currency: 'CHF',
    openingBalanceMinor: -500_000,
  });
  await seedTransactions(t.ctx.db, ubs, [
    { bookingDate: '2025-01-10', amountMinor: 10_000 },
    { bookingDate: '2025-04-10', amountMinor: 50_000 },
    { bookingDate: '2025-05-02', amountMinor: -20_000 },
  ]);
  for (const [date, balanceMinor] of [
    ['2025-02-01', -490_000],
    ['2025-04-15', -480_000],
  ] as const) {
    await recordBalanceSnapshot(t.ctx, { accountId: loan.id, date, balanceMinor });
  }
  await seedEurRates(t.ctx, [
    ['2024-12-31', '0.9400'],
    ['2025-02-19', '0.9500'],
    ['2025-03-31', '0.9600'],
    ['2025-04-30', '0.9800'],
    ['2025-05-20', '0.9700'],
  ]);
}

describe('Profit and loss change in Net worth', () => {
  it("follows Net cash flow as the statement's last row: Net worth at the Period's end less at its start", async () => {
    fixToday('2025-05-20');
    await household();

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    expect(rows.map((row) => row.id).slice(-2)).toEqual(['netCashFlow', 'netWorthChange']);
    const row = rowOf(rows, 'netWorthChange')!;
    expect(row.label).toBe('Change in Net worth');
    // −2,430.00 today less −2,840.00 on 31 March: the loan's snapshot and the euro count too.
    expect(row.value).toBe(41_000);
    expect(row.unconverted).toBe(0);
  });

  it('traces the change per interval, its points adding up to the row', async () => {
    fixToday('2025-05-20');
    await household();

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    const { sparkline } = rowOf(rows, 'netWorthChange')!;
    expect(sparkline.map((point) => [point.value, point.isPartial])).toEqual([
      [62_000, false],
      [-21_000, true],
    ]);
    expect(sparkline.map((point) => point.label)).toEqual(
      rowOf(rows, 'netCashFlow')!.sparkline.map((point) => point.label),
    );
  });

  it('follows the Period preset, and the Card Period when pinned', async () => {
    fixToday('2025-05-20');
    await household();

    const page = await loadSection(t.ctx, presetPeriod('year-to-date'), 'profitAndLoss');
    const pinned = await loadSection(t.ctx, presetPeriod('year-to-date'), 'profitAndLoss', {
      'profit-and-loss': 'quarter-to-date',
    });

    // Year to date is cut to the first Transaction, 10 January: from −3,060.00 on the 9th.
    expect(rowOf(page.rows, 'netWorthChange')?.value).toBe(63_000);
    expect(rowOf(pinned.rows, 'netWorthChange')?.value).toBe(41_000);
  });

  it('compares with the Comparison period, good when up, though the flows cover too little of it', async () => {
    fixToday('2025-05-20');
    await household();

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    // 1 Jan – 19 Feb: from −3,060.00 to −2,850.00. The Transactions start on 10 January, under
    // nine tenths of it, so the flows have no change; Net worth's balances still compare.
    const row = rowOf(rows, 'netWorthChange')!;
    expect(row.earlier).toBe(21_000);
    expect(row.change).toMatchObject({
      amount: 20_000,
      percent: 20_000 / 21_000,
      direction: 'up',
      isGood: true,
    });
    expect(rowOf(rows, 'netCashFlow')?.change).toBeNull();
  });

  it('reads a fall in Net worth against the Comparison period as bad', async () => {
    fixToday('2025-05-20');
    const ubs = await seedAccount(t.ctx, 'UBS');
    await seedTransactions(t.ctx.db, ubs, [
      { bookingDate: '2020-01-01', amountMinor: 0 },
      { bookingDate: '2025-02-01', amountMinor: 30_000 },
      { bookingDate: '2025-04-01', amountMinor: -10_000 },
    ]);

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    expect(rowOf(rows, 'netWorthChange')?.change).toMatchObject({
      amount: -40_000,
      direction: 'down',
      isGood: false,
    });
  });

  it("has no change when the Account data doesn't reach back to the Comparison period's start", async () => {
    fixToday('2025-05-20');
    const bank = await createBank(t.ctx, { name: 'BCGE' });
    const ubs = await createAccount(t.ctx, {
      bankId: bank.id,
      importFormat: null,
      kind: 'current',
      name: 'UBS',
      currency: 'CHF',
      openingBalanceMinor: 100_000,
      openingDate: '2025-01-05',
    });
    await seedTransactions(t.ctx.db, ubs, [
      { bookingDate: '2025-01-05', amountMinor: 0 },
      { bookingDate: '2025-04-10', amountMinor: 50_000 },
    ]);

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    const row = rowOf(rows, 'netWorthChange')!;
    expect(row.value).toBe(50_000);
    expect([row.earlier, row.change]).toEqual([null, null]);
  });

  it('opens the Accounts, not a Drill-down', async () => {
    fixToday('2025-05-20');
    await household();

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    const row = rowOf(rows, 'netWorthChange')!;
    expect(row.href).toBe('/accounts?date=2025-05-20');
    expect(row.change?.href).toBe('/accounts?date=2025-02-19');
  });

  it('leaves out and counts an Account with no FX rate, as Net worth does', async () => {
    fixToday('2025-05-20');
    const bank = await createBank(t.ctx, { name: 'BCGE' });
    const base = { bankId: bank.id, importFormat: null, kind: 'current' as const };
    const francs = await createAccount(t.ctx, {
      ...base,
      name: 'Francs',
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2024-01-01',
    });
    const euros = await createAccount(t.ctx, {
      ...base,
      name: 'Euros',
      currency: 'EUR',
      openingBalanceMinor: 100_000,
      openingDate: '2024-01-01',
    });
    await seedTransactions(t.ctx.db, francs, [{ bookingDate: '2025-04-10', amountMinor: 30_000 }]);
    await seedTransactions(t.ctx.db, euros, [{ bookingDate: '2025-04-11', amountMinor: 5_000 }]);

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    const row = rowOf(rows, 'netWorthChange')!;
    expect(row.value).toBe(30_000);
    expect(row.unconverted).toBe(1);
    expect(row.kind).toBe('balance');
  });
});
