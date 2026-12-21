import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedTransactions } from '@test/support/transactions';
import { presetPeriod } from '@/lib/analytics/period';
import { createAccount } from '../accounts';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import { createRealEstate, recordValuation } from '../real-estate';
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

    expect(rows.at(-1)?.id).toBe('netWorthChange');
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
    expect(row.href).toMatch(/^\/accounts\?date=2025-05-20&origin=analytics&/);
    expect(row.change?.href).toMatch(/^\/accounts\?date=2025-02-19&origin=analytics&/);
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

/**
 * The household, plus a house valued at 1,000,000.00 on 1 June 2024, 1,020,000.00 on 31 January
 * 2025 and 1,080,000.00 on 15 April 2025. Returns its id.
 */
async function householdWithHouse(): Promise<string> {
  await household();
  const house = await createRealEstate(t.ctx, { name: 'House' });
  for (const [date, amountMinor] of [
    ['2024-06-01', 100_000_000],
    ['2025-01-31', 102_000_000],
    ['2025-04-15', 108_000_000],
  ] as const) {
    await recordValuation(t.ctx, house.id, { date, amountMinor });
  }
  return house.id;
}

describe('Profit and loss Valuation effect', () => {
  it('measures the change in Real Estate values after the FX effect, kept out of Other balance changes', async () => {
    fixToday('2025-05-20');
    await householdWithHouse();

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    expect(rows.map((row) => row.id).slice(-4)).toEqual([
      'fxEffect',
      'valuationEffect',
      'otherBalanceChanges',
      'netWorthChange',
    ]);
    const row = rowOf(rows, 'valuationEffect')!;
    expect(row.label).toBe('Valuation effect');
    expect(row.kind).toBe('balance');
    // 1,020,000.00 on 31 March to 1,080,000.00 today.
    expect(row.value).toBe(6_000_000);
    // The euro alone moves the FX effect, and only the loan's snapshot of 15 April is left over.
    expect(rowOf(rows, 'fxEffect')?.value).toBe(1_000);
    expect(rowOf(rows, 'otherBalanceChanges')?.value).toBe(10_000);
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(6_041_000);
  });

  it('adds up from Net cash flow to the change in Net worth, over each interval too', async () => {
    fixToday('2025-05-20');
    await householdWithHouse();

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    const bridge = ['netCashFlow', 'fxEffect', 'valuationEffect', 'otherBalanceChanges'] as const;
    const netWorth = rowOf(rows, 'netWorthChange')!;
    expect(bridge.reduce((total, id) => total + rowOf(rows, id)!.value, 0)).toBe(netWorth.value);
    expect(rowOf(rows, 'valuationEffect')?.sparkline.map((point) => point.value)).toEqual([
      6_000_000, 0,
    ]);
    netWorth.sparkline.forEach((point, index) => {
      const steps = bridge.map((id) => rowOf(rows, id)!.sparkline[index]!.value);
      expect(steps.reduce((total, step) => total + step, 0)).toBe(point.value);
    });
  });

  it('compares with the Comparison period, as neither good nor bad', async () => {
    fixToday('2025-05-20');
    await householdWithHouse();

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    // 1 Jan – 19 Feb: 1,000,000.00 to 1,020,000.00.
    const row = rowOf(rows, 'valuationEffect')!;
    expect(row.earlier).toBe(2_000_000);
    expect(row.change).toMatchObject({ amount: 4_000_000, direction: 'up', isGood: null });
    expect(rowOf(rows, 'otherBalanceChanges')?.earlier).toBe(10_000);
  });

  it('opens its Real Estate, or the Real Estate section when there are several', async () => {
    fixToday('2025-05-20');
    const houseId = await householdWithHouse();

    const one = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');
    const flat = await createRealEstate(t.ctx, { name: 'Flat' });
    await recordValuation(t.ctx, flat.id, { date: '2025-01-01', amountMinor: 50_000_000 });
    const several = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    const row = rowOf(one.rows, 'valuationEffect')!;
    expect(row.href).toBe(`/mortgages/real-estate/${houseId}`);
    expect(row.change?.href).toBe(`/mortgages/real-estate/${houseId}`);
    expect(rowOf(several.rows, 'valuationEffect')?.href).toBe('/mortgages#real-estate');
  });

  it('is hidden when no Real Estate has a value in the Period or its Comparison period', async () => {
    fixToday('2025-05-20');
    await household();
    await createRealEstate(t.ctx, { name: 'Plot' });
    const later = await createRealEstate(t.ctx, { name: 'Chalet' });
    // Valued only after today, at zero before: no value in either stretch.
    await recordValuation(t.ctx, later.id, { date: '2025-06-01', amountMinor: 10_000_000 });

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    expect(rowOf(rows, 'valuationEffect')).toBeUndefined();
  });

  it('is shown at zero when a Real Estate kept its value through both stretches', async () => {
    fixToday('2025-05-20');
    await household();
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2020-01-01', amountMinor: 100_000_000 });

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    expect(rowOf(rows, 'valuationEffect')).toMatchObject({ value: 0, earlier: 0 });
  });

  it('is shown for a Real Estate valued only in the Comparison period', async () => {
    fixToday('2025-05-20');
    await household();
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2025-01-10', amountMinor: 100_000_000 });
    await recordValuation(t.ctx, house.id, { date: '2025-02-10', amountMinor: 0 });

    const { rows } = await loadSection(t.ctx, QUARTER_TO_DATE, 'profitAndLoss');

    // Bought and sold within 1 Jan – 19 Feb: no change over either stretch, yet it had a value.
    expect(rowOf(rows, 'valuationEffect')).toMatchObject({ value: 0, earlier: 0 });
  });
});
