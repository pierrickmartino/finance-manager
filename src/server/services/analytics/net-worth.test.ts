import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, seedEarlyStart } from '@test/support/analytics';
import { MONTHLY, QUARTERLY, YEARLY } from '@test/support/periods';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedLifePolicy } from '@test/support/pension';
import { seedTransactions } from '@test/support/transactions';
import { archiveAccount, createAccount } from '../accounts';
import { listAccountBalances } from '../accounts/balances';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import { createRealEstate, recordValuation } from '../real-estate';
import { presetPeriod, type Period } from '@/lib/analytics/period';
import type { ReportTable } from '../reporting';
import { swissToday } from '../fx/dates';
import { loadDataStart } from './data-start';
import { netWorthTrend } from './net-worth';
import { readingOf } from './reading';

/** Analytics' Net worth trend (spec #170): the Key figures' Net worth tile's sparkline. */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

/**
 * Today is 20 March 2025. Francs (CHF) opens mid-January 2025 with 1000.00, gains 200.00 in
 * February and loses 50.00 in March. Euros (EUR, archived but still holding 1000.00) opens in
 * December 2024. A Mortgage opens on 1 January 2025 at -3000.00 and is recorded at -2500.00
 * at the end of February. EUR is at 0.94 from the end of 2024 and 0.95 from the end of
 * February.
 */
async function dataset(): Promise<void> {
  const bank = await createBank(t.ctx, { name: 'BCGE' });
  const base = { bankId: bank.id, importFormat: null };
  const francs = await createAccount(t.ctx, {
    ...base,
    kind: 'current',
    name: 'Francs',
    currency: 'CHF',
    openingBalanceMinor: 100_000,
    openingDate: '2025-01-15',
  });
  await seedEarlyStart(t.ctx, francs);
  await seedTransactions(t.ctx.db, francs, [
    { bookingDate: '2025-02-10', amountMinor: 20_000 },
    { bookingDate: '2025-03-05', amountMinor: -5_000 },
  ]);
  const euros = await createAccount(t.ctx, {
    ...base,
    kind: 'savings',
    name: 'Euros',
    currency: 'EUR',
    openingBalanceMinor: 100_000,
    openingDate: '2024-12-01',
  });
  await archiveAccount(t.ctx, euros.id);
  const loan = await createAccount(t.ctx, {
    ...base,
    kind: 'loan',
    name: 'Mortgage',
    currency: 'CHF',
    openingBalanceMinor: -300_000,
    openingDate: '2025-01-01',
  });
  await recordBalanceSnapshot(t.ctx, {
    accountId: loan.id,
    date: '2025-02-28',
    balanceMinor: -250_000,
  });
  await seedEurRates(t.ctx, [
    ['2024-12-31', '0.9400'],
    ['2025-02-28', '0.9500'],
  ]);
}

// Today: Francs 1150.00, Euros 1000.00 EUR at 0.95, the Mortgage at -2500.00.
const TODAY = 115_000 + 95_000 - 250_000;
// The end of 2024: only Euros, at 0.94.
const END_OF_2024 = 94_000;

/** The trend over a Period read today, cut to the first Transaction as the Analytics page does. */
async function trendOf(period: Period): Promise<ReportTable> {
  const { firstTransaction } = await loadDataStart(t.ctx);
  return netWorthTrend(t.ctx, readingOf(period, swissToday(), firstTransaction));
}

const dated = (trend: ReportTable) =>
  trend.rows.map((row, r) => [row.label, trend.rowTotals[r], row.isPartial]);

describe('Net worth trend', () => {
  it("by month, has a point at the Period's start, each month end and today", async () => {
    fixToday('2025-03-20');
    await dataset();

    const trend = await trendOf(MONTHLY);

    // Last 12 months starts on 21 Mar 2024: the start, labelled with that day, reads the end
    // of 20 March, before any Account.
    expect(dated(trend).slice(0, 2)).toEqual([
      ['21 Mar 2024', 0, false],
      ['Mar 2024', 0, false],
    ]);
    expect(dated(trend).slice(10)).toEqual([
      ['Dec 2024', END_OF_2024, false],
      // January: Francs at its opening, the Mortgage at its opening.
      ['Jan 2025', 100_000 + 94_000 - 300_000, false],
      ['Feb 2025', 120_000 + 95_000 - 250_000, false],
      ['Mar 2025', TODAY, true],
    ]);
    expect(trend.rows).toHaveLength(14);
    expect(trend.unconvertedCount).toBe(0);
  });

  it("from mid-month, starts at the Period's first day, reading the day before's end", async () => {
    fixToday('2025-03-20');
    await dataset();

    const trend = await trendOf({ kind: 'custom', from: '2025-02-15' });

    // 14 February: Francs after its February gain, Euros at 0.94, the Mortgage at its opening.
    expect(dated(trend)).toEqual([
      ['15 Feb 2025', 120_000 + 94_000 - 300_000, false],
      ['Feb 2025', 120_000 + 95_000 - 250_000, false],
      ['Mar 2025', TODAY, true],
    ]);
  });

  it("by quarter and by year, has a point at the Period's start and each interval end", async () => {
    fixToday('2025-03-20');
    await dataset();

    const quarterly = await trendOf(QUARTERLY);
    const yearly = await trendOf(YEARLY);

    expect(quarterly.rows.map((row) => row.label)).toEqual([
      '1 Jan 2024',
      'Q1 2024',
      'Q2 2024',
      'Q3 2024',
      'Q4 2024',
      'Q1 2025',
    ]);
    expect(quarterly.rowTotals.at(-1)).toBe(TODAY);
    expect(yearly.rows.map((row) => row.label)).toEqual([
      '1 Jan 2021',
      '2021',
      '2022',
      '2023',
      '2024',
      '2025',
    ]);
    expect(yearly.rowTotals).toEqual([0, 0, 0, 0, END_OF_2024, TODAY]);
  });

  it('over Year to date, starts at the end of last year', async () => {
    fixToday('2025-03-20');
    await dataset();

    const trend = await trendOf(presetPeriod('year-to-date'));

    expect(dated(trend)).toEqual([
      ['1 Jan 2025', END_OF_2024, false],
      ['Jan 2025', 100_000 + 94_000 - 300_000, false],
      ['Feb 2025', 120_000 + 95_000 - 250_000, false],
      ['Mar 2025', TODAY, true],
    ]);
  });

  it("over a single interval, still has two points: the Period's start, then today", async () => {
    fixToday('2025-03-20');
    await dataset();

    const trend = await trendOf({ kind: 'custom', from: '2025-03-01' });

    expect(dated(trend)).toEqual([
      ['1 Mar 2025', 120_000 + 95_000 - 250_000, false],
      ['Mar 2025', TODAY, true],
    ]);
  });
});

/** The trend over a Period from `from` read today, the data starting no later than `from`. */
function trendFrom(from: string): Promise<ReportTable> {
  return netWorthTrend(t.ctx, readingOf({ kind: 'custom', from }, swissToday(), from));
}

/** The month-end points of a trend: every point but its start. */
const monthEnds = (trend: ReportTable) => trend.rowTotals.slice(1);

describe('Net worth trend valuation (ADR-0014)', () => {
  it('adds up, at each point, every Account balance the Accounts page shows for that day', async () => {
    fixToday('2025-03-31');
    await dataset();

    const trend = await trendFrom('2025-01-01');

    for (const [r, date] of ['2025-01-31', '2025-02-28', '2025-03-31'].entries()) {
      const balances = await listAccountBalances(t.ctx, { date });
      const expected = balances.reduce((sum, balance) => sum + (balance.chf?.amountMinor ?? 0), 0);
      expect(monthEnds(trend)[r]).toBe(expected);
    }
  });

  it('holds a snapshot-tracked loan constant between its Balance snapshots', async () => {
    fixToday('2025-05-31');
    const bank = await createBank(t.ctx, { name: 'BCGE' });
    const loan = await createAccount(t.ctx, {
      bankId: bank.id,
      importFormat: null,
      kind: 'loan',
      name: 'Mortgage',
      currency: 'CHF',
      openingBalanceMinor: -500_000,
      openingDate: '2024-12-01',
    });
    for (const [date, balanceMinor] of [
      ['2025-01-15', -480_000],
      ['2025-04-10', -450_000],
    ] as const) {
      await recordBalanceSnapshot(t.ctx, { accountId: loan.id, date, balanceMinor });
    }

    const trend = await trendFrom('2024-12-01');

    expect(monthEnds(trend)).toEqual([-500_000, -480_000, -480_000, -480_000, -450_000, -450_000]);
  });

  it("adds each Real Estate's value on the point's date, stepping at each Valuation", async () => {
    fixToday('2025-05-31');
    const bank = await createBank(t.ctx, { name: 'BCGE' });
    await createAccount(t.ctx, {
      bankId: bank.id,
      importFormat: null,
      kind: 'loan',
      name: 'Mortgage',
      currency: 'CHF',
      openingBalanceMinor: -500_000,
      openingDate: '2024-12-01',
    });
    const house = await createRealEstate(t.ctx, { name: 'House' });
    const flat = await createRealEstate(t.ctx, { name: 'Flat' });
    await recordValuation(t.ctx, house.id, { date: '2025-01-15', amountMinor: 600_000 });
    await recordValuation(t.ctx, house.id, { date: '2025-03-31', amountMinor: 650_000 });
    await recordValuation(t.ctx, flat.id, { date: '2025-02-01', amountMinor: 200_000 });
    // The Flat is sold in May: a last Valuation of zero.
    await recordValuation(t.ctx, flat.id, { date: '2025-05-10', amountMinor: 0 });

    const trend = await trendFrom('2024-12-01');

    // December: no Valuation yet, so the Real Estate adds nothing.
    expect(monthEnds(trend)).toEqual([
      -500_000,
      -500_000 + 600_000,
      -500_000 + 600_000 + 200_000,
      // A Valuation on the point's own date counts.
      -500_000 + 650_000 + 200_000,
      -500_000 + 650_000 + 200_000,
      -500_000 + 650_000,
    ]);
  });

  it('counts Real Estate even before any Account exists', async () => {
    fixToday('2025-03-31');
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2025-02-01', amountMinor: 600_000 });

    const trend = await trendFrom('2025-01-01');

    expect(monthEnds(trend)).toEqual([0, 600_000, 600_000]);
  });

  it("adds each Life policy's surrender value on the point's date, tied to 3a or not", async () => {
    fixToday('2025-05-31');
    await seedLifePolicy(t.ctx, 'Free', false, [
      ['2025-01-15', 60_000],
      ['2025-03-31', 65_000],
    ]);
    // Surrendered in May: a last value of zero.
    await seedLifePolicy(t.ctx, 'Tied', true, [
      ['2025-02-01', 20_000],
      ['2025-05-10', 0],
    ]);

    // Counted even before any Account exists, and nothing before the first value.
    expect(monthEnds(await trendFrom('2024-12-01'))).toEqual([
      0, 60_000, 80_000, 85_000, 85_000, 65_000,
    ]);
  });

  it("counts a credit card's negative balance against Net worth, as a loan's", async () => {
    fixToday('2025-02-28');
    const bank = await createBank(t.ctx, { name: 'Viseca' });
    const base = {
      bankId: bank.id,
      importFormat: null,
      currency: 'CHF',
      openingDate: '2025-01-01',
    };
    await createAccount(t.ctx, {
      ...base,
      kind: 'current',
      name: 'Francs',
      openingBalanceMinor: 100_000,
    });
    const card = await createAccount(t.ctx, {
      ...base,
      kind: 'credit_card',
      name: 'Viseca card',
      openingBalanceMinor: 0,
    });
    await seedTransactions(t.ctx.db, card, [{ bookingDate: '2025-02-10', amountMinor: -30_000 }]);

    const trend = await trendFrom('2025-01-01');

    expect(monthEnds(trend)).toEqual([100_000, 70_000]);
  });

  it('revalues a EUR Account at each point, so a point moves when only the rate changes', async () => {
    fixToday('2025-03-31');
    const bank = await createBank(t.ctx, { name: 'BCGE' });
    await createAccount(t.ctx, {
      bankId: bank.id,
      importFormat: null,
      kind: 'savings',
      name: 'Euros',
      currency: 'EUR',
      openingBalanceMinor: 100_000,
      openingDate: '2024-01-01',
    });
    await seedEurRates(t.ctx, [
      ['2024-12-31', '0.9400'],
      ['2025-02-28', '0.9500'],
      ['2025-03-31', '0.9300'],
    ]);

    const trend = await trendFrom('2025-01-01');

    expect(monthEnds(trend)).toEqual([94_000, 95_000, 93_000]);
  });

  it('leaves out and counts an Account with no FX rate for its balance', async () => {
    fixToday('2025-02-28');
    const bank = await createBank(t.ctx, { name: 'BCGE' });
    const base = { bankId: bank.id, importFormat: null, kind: 'current' as const };
    await createAccount(t.ctx, {
      ...base,
      name: 'Euros',
      currency: 'EUR',
      openingBalanceMinor: 100_000,
      openingDate: '2024-01-01',
    });
    await createAccount(t.ctx, {
      ...base,
      name: 'Francs',
      currency: 'CHF',
      openingBalanceMinor: 50_000,
      openingDate: '2024-01-01',
    });

    const trend = await trendFrom('2025-01-01');

    expect(monthEnds(trend)).toEqual([50_000, 50_000]);
    expect(trend.unconvertedCount).toBe(1);
  });
});
