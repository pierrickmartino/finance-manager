import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, seedAccount } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedTransactions } from '@test/support/transactions';
import type { Period } from '@/lib/analytics/period';
import { createAccount, type Account } from '../accounts';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { createRealEstate, recordValuation } from '../real-estate';
import { splitTransaction } from '../transactions';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import type { ProfitAndLossRow } from './profit-and-loss';

/**
 * The Profit and loss's FX effect and Other balance changes (spec #421, tickets #423 and
 * #424): the rows bridging Net cash flow to the change in Net worth. The FX effect is measured
 * (ADR-0041), cross-currency Transfers' slippage included; Other balance changes are whatever
 * else moved Net worth.
 */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

/** From 1 April 2025: on 20 May, compared with the 50 days before it, 10 February to 31 March. */
const SINCE_APRIL: Period = { kind: 'custom', from: '2025-04-01' };

const rowOf = (rows: readonly ProfitAndLossRow[], id: ProfitAndLossRow['id']) =>
  rows.find((row) => row.id === id);

/**
 * Today is 20 May 2025. Three Accounts open since 2024: UBS in CHF with 1,000.00, booking
 * 100.00 in on 20 February, 500.00 in on 10 April and 200.00 out on 2 May; a EUR savings Account
 * holding EUR 1,000.00 throughout, at 0.94 (9 Feb), 0.96 (31 Mar), 0.98 (30 Apr)
 * and 0.97 (20 May); and a CHF mortgage of 5,000.00 owed, tracked by Balance snapshots: 4,900.00
 * on 1 March, 4,800.00 on 15 April.
 *
 * Since 1 April: Net cash flow 300.00, the euro from 0.96 to 0.97 on EUR 1,000.00 is
 * 10.00, the mortgage's snapshot 100.00, and Net worth from −2,840.00 to −2,430.00, up 410.00.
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
    { bookingDate: '2025-02-20', amountMinor: 10_000 },
    { bookingDate: '2025-04-10', amountMinor: 50_000 },
    { bookingDate: '2025-05-02', amountMinor: -20_000 },
  ]);
  for (const [date, balanceMinor] of [
    ['2025-03-01', -490_000],
    ['2025-04-15', -480_000],
  ] as const) {
    await recordBalanceSnapshot(t.ctx, { accountId: loan.id, date, balanceMinor });
  }
  await seedEurRates(t.ctx, [
    ['2025-02-09', '0.9400'],
    ['2025-03-31', '0.9600'],
    ['2025-04-30', '0.9800'],
    ['2025-05-20', '0.9700'],
  ]);
}

/** A CHF Account whose data starts in 2020, so that the Period isn't cut to a later start. */
async function earlyFrancs(): Promise<void> {
  const francs = await seedAccount(t.ctx, 'UBS');
  await seedTransactions(t.ctx.db, francs, [{ bookingDate: '2020-01-01', amountMinor: 0 }]);
}

/** An Account opened on 1 January 2024 unless said otherwise. */
async function account(
  fields: Pick<Account, 'name' | 'currency' | 'openingBalanceMinor'> &
    Partial<Pick<Account, 'kind' | 'openingDate'>>,
): Promise<Account> {
  const bank = await createBank(t.ctx, { name: `Bank ${fields.name}` });
  return createAccount(t.ctx, {
    bankId: bank.id,
    importFormat: null,
    kind: 'current',
    openingDate: '2024-01-01',
    ...fields,
  });
}

/** EUR at 0.96 from 31 December to 30 April, 0.98 on 30 April and 0.97 today, 20 May. */
const QUARTER_RATES = [
  ['2024-12-31', '0.9600'],
  ['2025-04-30', '0.9800'],
  ['2025-05-20', '0.9700'],
] as const;

describe('Profit and loss FX effect and Other balance changes', () => {
  it('bridges Net cash flow to the change in Net worth, the rows adding up exactly', async () => {
    fixToday('2025-05-20');
    await household();

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    expect(rows.map((row) => row.id).slice(-4)).toEqual([
      'netCashFlow',
      'fxEffect',
      'otherBalanceChanges',
      'netWorthChange',
    ]);
    expect(rowOf(rows, 'fxEffect')).toMatchObject({
      label: 'FX effect',
      kind: 'balance',
      value: 1_000,
      unconverted: 0,
    });
    expect(rowOf(rows, 'otherBalanceChanges')).toMatchObject({
      label: 'Other balance changes',
      kind: 'balance',
      value: 10_000,
    });
    expect(rowOf(rows, 'netCashFlow')?.value).toBe(30_000);
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(41_000);
  });

  it("revalues EUR received or spent mid-Period only from its own date's rate", async () => {
    fixToday('2025-05-20');
    await earlyFrancs();
    const euros = await account({ name: 'Euros', currency: 'EUR', openingBalanceMinor: 100_000 });
    await seedTransactions(t.ctx.db, euros, [
      { bookingDate: '2025-04-10', amountMinor: -20_000 },
      { bookingDate: '2025-04-30', amountMinor: 50_000 },
    ]);
    await seedEurRates(t.ctx, QUARTER_RATES);

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // EUR 1,000.00 from 0.96 to 0.97: 10.00; EUR 200.00 spent at 0.96: −2.00; EUR 500.00
    // received at 0.98: −5.00.
    expect(rowOf(rows, 'fxEffect')?.value).toBe(300);
    // Net worth from 960.00 to 1,261.00, Net cash flow 490.00 − 192.00: nothing else.
    expect(rowOf(rows, 'netCashFlow')?.value).toBe(29_800);
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(30_100);
    expect(rowOf(rows, 'otherBalanceChanges')).toBeUndefined();
  });

  it('keeps the FX effect at zero when only a Valuation moves (story 41)', async () => {
    fixToday('2025-05-20');
    await earlyFrancs();
    await account({ name: 'Euros', currency: 'EUR', openingBalanceMinor: 100_000 });
    await seedEurRates(t.ctx, [
      ['2024-12-31', '0.9600'],
      ['2025-05-20', '0.9600'],
    ]);
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2025-01-01', amountMinor: 100_000_000 });
    await recordValuation(t.ctx, house.id, { date: '2025-04-15', amountMinor: 105_000_000 });

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // The euro holds at 0.96: the house's 50,000.00 is its Valuation effect, never FX.
    expect(rowOf(rows, 'fxEffect')).toMatchObject({ value: 0, unconverted: 0 });
    expect(rowOf(rows, 'valuationEffect')?.value).toBe(5_000_000);
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(5_000_000);
  });

  it("puts a EUR loan's Balance snapshot change in Other balance changes, its balance still revalued", async () => {
    fixToday('2025-05-20');
    await earlyFrancs();
    const loan = await account({
      name: 'Mortgage',
      kind: 'loan',
      currency: 'EUR',
      openingBalanceMinor: -100_000,
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-04-15',
      balanceMinor: -90_000,
    });
    await seedEurRates(t.ctx, QUARTER_RATES);

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // EUR 1,000.00 owed from 0.96 to 0.97: −10.00; EUR 100.00 repaid at 0.96: 1.00.
    expect(rowOf(rows, 'fxEffect')?.value).toBe(-900);
    // EUR 100.00 repaid on 15 April at 0.96.
    expect(rowOf(rows, 'otherBalanceChanges')?.value).toBe(9_600);
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(8_700);
  });

  it('puts the opening balance of an Account opening within the Period in Other balance changes', async () => {
    fixToday('2025-05-20');
    await earlyFrancs();
    const euros = await account({
      name: 'Euros',
      currency: 'EUR',
      openingBalanceMinor: 100_000,
      openingDate: '2025-04-20',
    });
    await seedTransactions(t.ctx.db, euros, [{ bookingDate: '2025-04-20', amountMinor: 10_000 }]);
    await account({
      name: 'Francs',
      currency: 'CHF',
      openingBalanceMinor: 50_000,
      openingDate: '2025-04-20',
    });
    await seedEurRates(t.ctx, QUARTER_RATES);

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // EUR 1,100.00 from 0.96 on 20 April to 0.97, its first EUR 100.00 a flow.
    expect(rowOf(rows, 'netCashFlow')?.value).toBe(9_600);
    expect(rowOf(rows, 'fxEffect')?.value).toBe(1_100);
    // EUR 1,000.00 at 0.96 and CHF 500.00.
    expect(rowOf(rows, 'otherBalanceChanges')?.value).toBe(146_000);
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(156_700);
  });

  it.each([
    ['equal to', -100_000],
    ['other than', -120_000],
  ])(
    "counts a EUR loan's opening day once when a Balance snapshot %s its opening balance falls on it",
    async (_, openingBalanceMinor) => {
      fixToday('2025-05-20');
      await earlyFrancs();
      const openingDate = '2025-04-20';
      const loan = await account({
        name: 'Mortgage',
        kind: 'loan',
        currency: 'EUR',
        openingBalanceMinor,
        openingDate,
      });
      await recordBalanceSnapshot(t.ctx, {
        accountId: loan.id,
        date: openingDate,
        balanceMinor: -100_000,
      });
      await seedEurRates(t.ctx, QUARTER_RATES);

      const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

      // EUR 1,000.00 owed from 0.96 on 20 April to 0.97.
      expect(rowOf(rows, 'fxEffect')?.value).toBe(-1_000);
      expect(rowOf(rows, 'otherBalanceChanges')?.value).toBe(-96_000);
      expect(rowOf(rows, 'netWorthChange')?.value).toBe(-97_000);
    },
  );

  it('hides the FX effect when only CHF Accounts hold money', async () => {
    fixToday('2025-05-20');
    const francs = await seedAccount(t.ctx, 'UBS');
    await seedTransactions(t.ctx.db, francs, [
      { bookingDate: '2020-01-01', amountMinor: 0 },
      { bookingDate: '2025-04-10', amountMinor: 30_000 },
    ]);
    await seedEurRates(t.ctx, QUARTER_RATES);

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    expect(rows.map((row) => row.id).slice(-2)).toEqual(['netCashFlow', 'netWorthChange']);
  });

  it('shows the FX effect at zero when a EUR Account holds money and the rate stayed flat', async () => {
    fixToday('2025-05-20');
    await earlyFrancs();
    await account({ name: 'Euros', currency: 'EUR', openingBalanceMinor: 100_000 });
    await seedEurRates(t.ctx, [['2024-12-31', '0.9600']]);

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    expect(rowOf(rows, 'fxEffect')?.value).toBe(0);
    expect(rowOf(rows, 'otherBalanceChanges')).toBeUndefined();
  });

  it('shows the FX effect when a EUR Account held money only in the Comparison period', async () => {
    fixToday('2025-05-20');
    await earlyFrancs();
    const euros = await account({ name: 'Euros', currency: 'EUR', openingBalanceMinor: 100_000 });
    await seedTransactions(t.ctx.db, euros, [{ bookingDate: '2025-02-10', amountMinor: -100_000 }]);
    await seedEurRates(t.ctx, QUARTER_RATES);

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    expect(rowOf(rows, 'fxEffect')?.value).toBe(0);
  });

  it('shows Other balance changes at zero when there were some only in the Comparison period', async () => {
    fixToday('2025-05-20');
    await earlyFrancs();
    const loan = await account({
      name: 'Mortgage',
      kind: 'loan',
      currency: 'CHF',
      openingBalanceMinor: -500_000,
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: loan.id,
      date: '2025-03-01',
      balanceMinor: -490_000,
    });

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    expect(rowOf(rows, 'otherBalanceChanges')).toMatchObject({ value: 0, earlier: 10_000 });
  });

  it('compares both rows like the change in Net worth, as neither good nor bad', async () => {
    fixToday('2025-05-20');
    await household();

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // 10 Feb – 31 Mar, though the flows cover too little of it: the euro from 0.94 to 0.96 on
    // EUR 1,000.00, and the mortgage's snapshot of 1 March.
    expect(rowOf(rows, 'netCashFlow')?.change).toBeNull();
    const fx = rowOf(rows, 'fxEffect')!;
    expect(fx.earlier).toBe(2_000);
    expect(fx.change).toMatchObject({ amount: -1_000, direction: 'down', isGood: null });
    const other = rowOf(rows, 'otherBalanceChanges')!;
    expect(other.earlier).toBe(10_000);
    expect(other.change).toMatchObject({ amount: 0, direction: 'flat', isGood: null });
  });

  it('traces both rows per interval, their points adding up to the row', async () => {
    fixToday('2025-05-20');
    await household();

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // April: 0.96 to 0.98; May: 0.98 to 0.97.
    expect(rowOf(rows, 'fxEffect')?.sparkline.map((point) => point.value)).toEqual([2_000, -1_000]);
    expect(rowOf(rows, 'otherBalanceChanges')?.sparkline.map((point) => point.value)).toEqual([
      10_000, 0,
    ]);
  });

  it('follows the Card Period when pinned', async () => {
    fixToday('2025-05-20');
    await household();

    const pinned = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss', {
      'profit-and-loss': 'year-to-date',
    });

    // Year to date is cut to the first Transaction, 20 February: the euro from 0.94 to 0.97, and
    // both of the mortgage's snapshots.
    expect(rowOf(pinned.rows, 'fxEffect')?.value).toBe(3_000);
    expect(rowOf(pinned.rows, 'otherBalanceChanges')?.value).toBe(20_000);
  });

  it('opens the Accounts, not a Drill-down', async () => {
    fixToday('2025-05-20');
    await household();

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    for (const id of ['fxEffect', 'otherBalanceChanges'] as const) {
      expect(rowOf(rows, id)?.href).toMatch(/^\/accounts\?date=2025-05-20&origin=analytics&/);
      expect(rowOf(rows, id)?.change?.href).toMatch(
        /^\/accounts\?date=2025-03-31&origin=analytics&/,
      );
    }
  });

  it('says what makes the FX effect up, its parts adding up to it', async () => {
    fixToday('2025-05-20');
    await household();

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    const row = rowOf(rows, 'fxEffect')!;
    expect(row.parts.length).toBeGreaterThan(0);
    expect(row.parts.reduce((sum, part) => sum + part.value, 0)).toBe(row.value);
    expect(rowOf(rows, 'income')?.parts).toEqual([]);
  });

  it('leaves out and counts a EUR Account with no FX rate', async () => {
    fixToday('2025-05-20');
    await earlyFrancs();
    const euros = await account({ name: 'Euros', currency: 'EUR', openingBalanceMinor: 100_000 });
    await seedTransactions(t.ctx.db, euros, [{ bookingDate: '2025-04-11', amountMinor: 5_000 }]);

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    expect(rowOf(rows, 'fxEffect')).toMatchObject({ value: 0, unconverted: 1 });
  });

  it('measures a EUR Account from the first Net worth point its FX rate reaches', async () => {
    fixToday('2025-05-20');
    await earlyFrancs();
    await account({ name: 'Euros', currency: 'EUR', openingBalanceMinor: 100_000 });
    await seedEurRates(t.ctx, [
      ['2025-04-15', '0.9600'],
      ['2025-04-30', '0.9800'],
      ['2025-05-20', '0.9700'],
    ]);

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // April: no rate on 31 March, left out of Net worth there; May: EUR 1,000.00 from 0.98 to
    // 0.97, −10.00.
    const fx = rowOf(rows, 'fxEffect')!;
    expect(fx).toMatchObject({ value: -1_000, unconverted: 1 });
    expect(fx.sparkline.map((point) => point.value)).toEqual([0, -1_000]);
    // EUR 1,000.00 entering Net worth at 0.98 on 30 April.
    expect(rowOf(rows, 'otherBalanceChanges')?.value).toBe(98_000);
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(97_000);
  });
});

/**
 * A CHF Account with CHF 2,000.00 and an empty EUR Account, both open since 2024, EUR at
 * QUARTER_RATES. Returns the two Accounts.
 */
async function francsAndEuros(): Promise<{ francs: Account; euros: Account }> {
  await earlyFrancs();
  const francs = await account({ name: 'Francs', currency: 'CHF', openingBalanceMinor: 200_000 });
  const euros = await account({ name: 'Euros', currency: 'EUR', openingBalanceMinor: 0 });
  await seedEurRates(t.ctx, QUARTER_RATES);
  return { francs, euros };
}

/** Links a Transfer between a whole Transaction out of `from` and one into `to`. */
async function transfer(
  from: Account,
  out: { bookingDate: string; amountMinor: number },
  to: Account,
  into: { bookingDate: string; amountMinor: number },
): Promise<void> {
  const [outId] = await seedTransactions(t.ctx.db, from, [out]);
  const [inId] = await seedTransactions(t.ctx.db, to, [into]);
  await linkTransfer(t.ctx, { sides: [transactionSide(outId!), transactionSide(inId!)] });
}

describe('Profit and loss FX effect of cross-currency Transfers', () => {
  it("lowers the FX effect by what a Transfer lost against the day's FX rate", async () => {
    fixToday('2025-05-20');
    const { francs, euros } = await francsAndEuros();
    // CHF 980.00 out for EUR 1,000.00, worth CHF 970.00 at today's 0.97.
    await transfer(francs, { bookingDate: '2025-05-20', amountMinor: -98_000 }, euros, {
      bookingDate: '2025-05-20',
      amountMinor: 100_000,
    });

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    expect(rowOf(rows, 'netCashFlow')?.value).toBe(0);
    expect(rowOf(rows, 'fxEffect')?.value).toBe(-1_000);
    expect(rowOf(rows, 'otherBalanceChanges')).toBeUndefined();
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(-1_000);
  });

  it("raises the FX effect by what a Transfer gained, each side at its own date's rate", async () => {
    fixToday('2025-05-20');
    const { francs, euros } = await francsAndEuros();
    // CHF 970.00 out on 29 April for EUR 1,000.00 in on 30 April, worth CHF 980.00 at 0.98.
    await transfer(francs, { bookingDate: '2025-04-29', amountMinor: -97_000 }, euros, {
      bookingDate: '2025-04-30',
      amountMinor: 100_000,
    });

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // April: the Transfer's 10.00; May: EUR 1,000.00 from 0.98 to 0.97, −10.00.
    const fx = rowOf(rows, 'fxEffect')!;
    expect(fx.value).toBe(0);
    expect(fx.sparkline.map((point) => point.value)).toEqual([1_000, -1_000]);
    expect(rowOf(rows, 'otherBalanceChanges')).toBeUndefined();
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(0);
  });

  it('counts a Transfer whose side is a Split line like one of whole Transactions', async () => {
    fixToday('2025-05-20');
    const { francs, euros } = await francsAndEuros();
    const [payment] = await seedTransactions(t.ctx.db, francs, [
      { bookingDate: '2025-05-20', amountMinor: -150_000 },
    ]);
    const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
    const groceries = await createCategory(t.ctx, { groupId: living.id, name: 'Groceries' });
    const { splitLines } = await splitTransaction(t.ctx, payment!, [
      { amountMinor: -98_000, categoryId: groceries.id },
      { amountMinor: -52_000, categoryId: groceries.id },
    ]);
    const [credit] = await seedTransactions(t.ctx.db, euros, [
      { bookingDate: '2025-05-20', amountMinor: 100_000 },
    ]);
    await linkTransfer(t.ctx, {
      sides: [splitLineSide(splitLines[0]!.id), transactionSide(credit!)],
    });

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // CHF 980.00 out for EUR 1,000.00 worth CHF 970.00; the other line's 520.00 a flow.
    expect(rowOf(rows, 'netCashFlow')?.value).toBe(-52_000);
    expect(rowOf(rows, 'fxEffect')?.value).toBe(-1_000);
    expect(rowOf(rows, 'otherBalanceChanges')).toBeUndefined();
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(-53_000);
  });

  it('gives a Transfer between two Accounts of one Currency no FX effect', async () => {
    fixToday('2025-05-20');
    const { francs, euros } = await francsAndEuros();
    const savings = await account({ name: 'Savings', currency: 'CHF', openingBalanceMinor: 0 });
    const moreEuros = await account({
      name: 'More euros',
      currency: 'EUR',
      openingBalanceMinor: 0,
    });
    await seedTransactions(t.ctx.db, euros, [{ bookingDate: '2025-04-01', amountMinor: 100_000 }]);
    await transfer(francs, { bookingDate: '2025-04-10', amountMinor: -50_000 }, savings, {
      bookingDate: '2025-04-10',
      amountMinor: 50_000,
    });
    await transfer(euros, { bookingDate: '2025-05-20', amountMinor: -40_000 }, moreEuros, {
      bookingDate: '2025-05-20',
      amountMinor: 40_000,
    });

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // EUR 1,000.00 received at 0.96, now at 0.97: 10.00, wherever it sits.
    expect(rowOf(rows, 'fxEffect')?.value).toBe(1_000);
    expect(rowOf(rows, 'otherBalanceChanges')).toBeUndefined();
  });

  it("counts the slippage on the later side's date, in transit until then", async () => {
    fixToday('2025-05-20');
    const { francs, euros } = await francsAndEuros();
    // CHF 990.00 out on 30 April, EUR 1,000.00 in on 2 May, worth CHF 980.00 at 0.98.
    await transfer(francs, { bookingDate: '2025-04-30', amountMinor: -99_000 }, euros, {
      bookingDate: '2025-05-02',
      amountMinor: 100_000,
    });

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // May: the Transfer's −10.00 and EUR 1,000.00 from 0.98 to 0.97, −10.00.
    const fx = rowOf(rows, 'fxEffect')!;
    expect(fx.value).toBe(-2_000);
    expect(fx.sparkline.map((point) => point.value)).toEqual([0, -2_000]);
    expect(rowOf(rows, 'otherBalanceChanges')).toBeUndefined();
    expect(rowOf(rows, 'netWorthChange')?.value).toBe(-2_000);
  });

  it('counts the slippage over the Comparison period too', async () => {
    fixToday('2025-05-20');
    const { francs, euros } = await francsAndEuros();
    // CHF 970.00 out for EUR 1,000.00 on 10 February, worth CHF 960.00 at 0.96.
    await transfer(francs, { bookingDate: '2025-02-10', amountMinor: -97_000 }, euros, {
      bookingDate: '2025-02-10',
      amountMinor: 100_000,
    });

    const { rows } = await loadSection(t.ctx, SINCE_APRIL, 'profitAndLoss');

    // Now: EUR 1,000.00 from 0.96 to 0.97.
    const fx = rowOf(rows, 'fxEffect')!;
    expect(fx.value).toBe(1_000);
    expect(fx.earlier).toBe(-1_000);
    expect(rowOf(rows, 'otherBalanceChanges')).toBeUndefined();
  });
});
