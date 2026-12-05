import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions } from '@test/support/transactions';
import { seedEurRates } from '@test/support/fx';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { commitImport, previewImport } from '../imports';
import { splitTransaction } from '../transactions';
import { editClassification } from '../transactions/classification';
import { createManualTransaction } from '../transactions/manual';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import { createAccount, type Account } from '.';
import { listAccountBalances } from './balances';
import { readLedger, type Ledger, type LedgerTransactionRow } from './ledger';

const t = setupTestDatabase();

/** "Last 30 days" read on 31 October 2025: 2 to 31 October. */
const TODAY = '2025-10-31';

async function account(
  name = 'Current',
  opening: { openingBalanceMinor?: number; openingDate?: string } = {},
): Promise<Account> {
  const bank = await createBank(t.ctx, { name: `Bank ${name}` });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name,
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: opening.openingBalanceMinor ?? 100_000,
    openingDate: opening.openingDate ?? '2025-01-01',
  });
}

const lastThirtyDays = (accountId: string) =>
  readLedger(t.ctx, { accountId, preset: 'rolling-30-days', today: TODAY });

/** The Ledger's Transaction rows, in Ledger order. */
const transactionRows = (ledger: Ledger): LedgerTransactionRow[] =>
  ledger.rows.filter((row): row is LedgerTransactionRow => row.kind === 'transaction');

describe('readLedger', () => {
  it('reads the last 30 days between the opening and closing balances, oldest first', async () => {
    const current = await account();
    const [, oct5, oct20] = await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-09-15', amountMinor: -10_000, rawDescription: 'BEFORE' },
      { bookingDate: '2025-10-05', amountMinor: -2_500, rawDescription: 'COOP' },
      { bookingDate: '2025-10-20', amountMinor: 500_000, rawDescription: 'SALARY' },
      { bookingDate: '2025-11-02', amountMinor: -1_000, rawDescription: 'AFTER' },
    ]);

    const ledger = await lastThirtyDays(current.id);

    expect(ledger.period).toEqual({ from: '2025-10-02', to: '2025-10-31' });
    expect(ledger.opening).toEqual({ date: '2025-10-01', balanceMinor: 90_000 });
    expect(ledger.closing).toEqual({ date: '2025-10-31', balanceMinor: 587_500 });
    expect(
      transactionRows(ledger).map((row) => [
        row.id,
        row.date,
        row.amountMinor,
        row.balanceAfterMinor,
      ]),
    ).toEqual([
      [oct5, '2025-10-05', -2_500, 87_500],
      [oct20, '2025-10-20', 500_000, 587_500],
    ]);
  });

  it('keeps same-day Transactions in the Bank order, the running balance following it', async () => {
    const current = await account();
    const [late, first, second, third] = await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-12', amountMinor: -300, rawDescription: 'LATER DAY' },
      { bookingDate: '2025-10-10', amountMinor: -5_000, rawDescription: 'FIRST' },
      { bookingDate: '2025-10-10', amountMinor: 20_000, rawDescription: 'SECOND' },
      { bookingDate: '2025-10-10', amountMinor: -1_000, rawDescription: 'THIRD' },
    ]);
    const manual = await createManualTransaction(t.ctx, {
      accountId: current.id,
      bookingDate: '2025-10-10',
      amountMinor: -200,
      description: 'Cash',
    });

    const ledger = await lastThirtyDays(current.id);

    expect(transactionRows(ledger).map((row) => [row.id, row.balanceAfterMinor])).toEqual([
      [first, 95_000],
      [second, 115_000],
      [third, 114_000],
      [manual.id, 113_800],
      [late, 113_500],
    ]);
    expect(ledger.closing.balanceMinor).toBe(113_500);
  });

  describe("around the Account's opening date", () => {
    it('counts the opening balance from its date, as a row of its own', async () => {
      const current = await account('Current', {
        openingBalanceMinor: 100_000,
        openingDate: '2025-10-15',
      });
      const [oct10, oct15, oct20] = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-10-10', amountMinor: -500, rawDescription: 'BEFORE OPENING' },
        { bookingDate: '2025-10-15', amountMinor: -1_000, rawDescription: 'ON OPENING' },
        { bookingDate: '2025-10-20', amountMinor: 2_000, rawDescription: 'AFTER OPENING' },
      ]);

      const ledger = await lastThirtyDays(current.id);

      expect(ledger.opening.balanceMinor).toBe(0);
      expect(ledger.rows).toEqual([
        expect.objectContaining({ kind: 'transaction', id: oct10, balanceAfterMinor: -500 }),
        {
          kind: 'accountOpening',
          date: '2025-10-15',
          amountMinor: 100_000,
          balanceAfterMinor: 99_500,
        },
        expect.objectContaining({ kind: 'transaction', id: oct15, balanceAfterMinor: 98_500 }),
        expect.objectContaining({ kind: 'transaction', id: oct20, balanceAfterMinor: 100_500 }),
      ]);
      expect(ledger.closing.balanceMinor).toBe(100_500);
    });

    it('opens at zero when the Period starts on the opening date', async () => {
      const current = await account('Current', {
        openingBalanceMinor: 40_000,
        openingDate: '2025-10-02',
      });

      const ledger = await lastThirtyDays(current.id);

      expect(ledger.opening).toEqual({ date: '2025-10-01', balanceMinor: 0 });
      expect(ledger.rows).toEqual([
        {
          kind: 'accountOpening',
          date: '2025-10-02',
          amountMinor: 40_000,
          balanceAfterMinor: 40_000,
        },
      ]);
      expect(ledger.closing.balanceMinor).toBe(40_000);
    });

    it('has the opening balance in the balance on top when the Account opened earlier', async () => {
      const current = await account('Current', {
        openingBalanceMinor: 40_000,
        openingDate: '2025-10-01',
      });

      const ledger = await lastThirtyDays(current.id);

      expect(ledger.opening.balanceMinor).toBe(40_000);
      expect(ledger.rows).toEqual([]);
      expect(ledger.closing.balanceMinor).toBe(40_000);
    });
  });

  it('names each row by its Payee, else by its raw description', async () => {
    const current = await account();
    const [withPayee, withoutPayee] = await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-05', amountMinor: -2_500, rawDescription: 'COOP-2041 BASEL' },
      {
        bookingDate: '2025-10-06',
        amountMinor: -900,
        rawDescription: 'MIGROS 0815 ZUERICH',
        counterpartyName: 'Migros',
      },
    ]);
    await editClassification(t.ctx, withPayee!, { payeeName: 'Coop' });

    const ledger = await lastThirtyDays(current.id);

    expect(transactionRows(ledger).map((row) => [row.id, row.name])).toEqual([
      [withPayee, 'Coop'],
      [withoutPayee, 'MIGROS 0815 ZUERICH'],
    ]);
  });

  describe('classification', () => {
    async function category(name: string) {
      const group = await createCategoryGroup(t.ctx, { name: `Group ${name}`, type: 'expense' });
      return createCategory(t.ctx, { groupId: group.id, name });
    }

    it('gives a Category, or Unclassified', async () => {
      const current = await account();
      const [groceriesRow, unclassified] = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-10-05', amountMinor: -2_500, rawDescription: 'COOP' },
        { bookingDate: '2025-10-06', amountMinor: -900, rawDescription: 'UNKNOWN' },
      ]);
      const groceries = await category('Groceries');
      await editClassification(t.ctx, groceriesRow!, { categoryId: groceries.id });

      const ledger = await lastThirtyDays(current.id);

      expect(transactionRows(ledger).map((row) => [row.id, row.classification])).toEqual([
        [groceriesRow, { kind: 'category', name: 'Groceries' }],
        [unclassified, { kind: 'unclassified' }],
      ]);
    });

    it('shows a Split Transaction as one row with its whole amount and its number of lines', async () => {
      const current = await account();
      const [split] = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-10-05', amountMinor: -15_000, rawDescription: 'MANOR' },
      ]);
      const [food, home] = [await category('Food'), await category('Home')];
      await splitTransaction(t.ctx, split!, [
        { amountMinor: -10_000, categoryId: food.id },
        { amountMinor: -5_000, categoryId: home.id },
      ]);

      const ledger = await lastThirtyDays(current.id);

      expect(transactionRows(ledger)).toEqual([
        expect.objectContaining({
          id: split,
          amountMinor: -15_000,
          balanceAfterMinor: 85_000,
          classification: { kind: 'split', lineCount: 2 },
        }),
      ]);
    });

    it('names the other Account of a Transfer side, to it when paid and from it when received', async () => {
      const current = await account('Current');
      const savings = await account('Savings');
      const [paid, received] = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-10-05', amountMinor: -50_000, rawDescription: 'TO SAVINGS' },
        { bookingDate: '2025-10-25', amountMinor: 20_000, rawDescription: 'FROM SAVINGS' },
      ]);
      const [deposit, withdrawal] = await seedTransactions(t.ctx.db, savings, [
        { bookingDate: '2025-10-05', amountMinor: 50_000, rawDescription: 'FROM CURRENT' },
        { bookingDate: '2025-10-25', amountMinor: -20_000, rawDescription: 'TO CURRENT' },
      ]);
      await linkTransfer(t.ctx, { sides: [transactionSide(paid!), transactionSide(deposit!)] });
      await linkTransfer(t.ctx, {
        sides: [transactionSide(withdrawal!), transactionSide(received!)],
      });

      const ledger = await lastThirtyDays(current.id);

      expect(transactionRows(ledger).map((row) => row.classification)).toEqual([
        { kind: 'transfer', direction: 'to', accountName: 'Savings' },
        { kind: 'transfer', direction: 'from', accountName: 'Savings' },
      ]);
    });

    it('names the Account of a Split line on the other side of a Transfer', async () => {
      const current = await account('Current');
      const savings = await account('Savings');
      const [received] = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-10-05', amountMinor: 10_000, rawDescription: 'FROM SAVINGS' },
      ]);
      const [aggregated] = await seedTransactions(t.ctx.db, savings, [
        { bookingDate: '2025-10-05', amountMinor: -15_000, rawDescription: 'ORDERS' },
      ]);
      const rent = await category('Rent');
      const split = await splitTransaction(t.ctx, aggregated!, [
        { amountMinor: -10_000, categoryId: rent.id },
        { amountMinor: -5_000, categoryId: rent.id },
      ]);
      await linkTransfer(t.ctx, {
        sides: [splitLineSide(split.splitLines[0]!.id), transactionSide(received!)],
      });

      const [currentLedger, savingsLedger] = [
        await lastThirtyDays(current.id),
        await lastThirtyDays(savings.id),
      ];

      expect(transactionRows(currentLedger)[0]!.classification).toEqual({
        kind: 'transfer',
        direction: 'from',
        accountName: 'Savings',
      });
      expect(transactionRows(savingsLedger)[0]!.classification).toEqual({
        kind: 'split',
        lineCount: 2,
      });
    });
  });

  describe('by month', () => {
    /** "Last 60 days" read on 10 November 2025: 12 September to 10 November. */
    const lastSixtyDays = (accountId: string) =>
      readLedger(t.ctx, { accountId, preset: 'rolling-60-days', today: '2025-11-10' });

    /** Opening balance 90_000 on 11 September; three months, the first and last partial. */
    async function threeMonths() {
      const current = await account();
      const ids = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-09-05', amountMinor: -10_000, rawDescription: 'BEFORE' },
        { bookingDate: '2025-09-15', amountMinor: 1_000, rawDescription: 'REFUND' },
        { bookingDate: '2025-09-20', amountMinor: -300, rawDescription: 'BAKERY' },
        { bookingDate: '2025-10-03', amountMinor: -2_000, rawDescription: 'RENT' },
        { bookingDate: '2025-10-10', amountMinor: 5_000, rawDescription: 'SALARY' },
        { bookingDate: '2025-10-10', amountMinor: -100, rawDescription: 'FEE' },
        { bookingDate: '2025-11-05', amountMinor: -700, rawDescription: 'COOP' },
        { bookingDate: '2025-11-15', amountMinor: 9_000, rawDescription: 'AFTER' },
      ]);
      return { current, ids };
    }

    it("sums the Period's money in and money out, only within its days", async () => {
      const { current } = await threeMonths();

      const ledger = await lastSixtyDays(current.id);

      expect(ledger.period).toEqual({ from: '2025-09-12', to: '2025-11-10' });
      expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([6_000, -3_100]);
    });

    it('groups every row under its calendar month, partial first and last months included', async () => {
      const { current, ids } = await threeMonths();
      const [, sep15, sep20, oct3, oct10a, oct10b, nov5] = ids;

      const ledger = await lastSixtyDays(current.id);

      expect(
        ledger.months.map((month) => ({
          key: month.key,
          span: month.period,
          money: [month.moneyInMinor, month.moneyOutMinor],
          closing: month.closing,
          rows: month.rows.map((row) => (row.kind === 'transaction' ? row.id : row.kind)),
        })),
      ).toEqual([
        {
          key: '2025-09',
          span: { from: '2025-09-12', to: '2025-09-30' },
          money: [1_000, -300],
          closing: { date: '2025-09-30', balanceMinor: 90_700 },
          rows: [sep15, sep20],
        },
        {
          key: '2025-10',
          span: { from: '2025-10-01', to: '2025-10-31' },
          money: [5_000, -2_100],
          closing: { date: '2025-10-31', balanceMinor: 93_600 },
          rows: [oct3, oct10a, oct10b],
        },
        {
          key: '2025-11',
          span: { from: '2025-11-01', to: '2025-11-10' },
          money: [0, -700],
          closing: { date: '2025-11-10', balanceMinor: 92_900 },
          rows: [nov5],
        },
      ]);
      expect(ledger.months.flatMap((month) => month.rows)).toEqual(ledger.rows);
    });

    it("closes each month on the Account's computed balance at its end", async () => {
      const { current } = await threeMonths();
      const computedOn = async (date: string) =>
        (await listAccountBalances(t.ctx, { date })).find((b) => b.account.id === current.id)!
          .balanceMinor;

      const ledger = await lastSixtyDays(current.id);

      for (const month of ledger.months) {
        expect(month.closing.balanceMinor).toBe(await computedOn(month.closing.date));
      }
      expect(ledger.months.at(-1)!.closing).toEqual(ledger.closing);
    });

    it('lists a month with no rows, its closing balance carried over', async () => {
      const current = await account();
      await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-09-15', amountMinor: -1_000, rawDescription: 'SEPTEMBER' },
      ]);

      const ledger = await lastSixtyDays(current.id);

      expect(
        ledger.months.map((month) => [
          month.key,
          month.moneyInMinor,
          month.moneyOutMinor,
          month.closing.balanceMinor,
          month.rows.length,
        ]),
      ).toEqual([
        ['2025-09', 0, -1_000, 99_000, 1],
        ['2025-10', 0, 0, 99_000, 0],
        ['2025-11', 0, 0, 99_000, 0],
      ]);
    });

    it("counts the Account's opening balance in the month's closing balance, not as money in", async () => {
      const current = await account('Current', {
        openingBalanceMinor: 40_000,
        openingDate: '2025-10-20',
      });
      await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-10-25', amountMinor: 3_000, rawDescription: 'GIFT' },
      ]);

      const ledger = await lastSixtyDays(current.id);
      const october = ledger.months.find((month) => month.key === '2025-10')!;

      expect(october.rows.map((row) => row.kind)).toEqual(['accountOpening', 'transaction']);
      expect([october.moneyInMinor, october.moneyOutMinor]).toEqual([3_000, 0]);
      expect(october.closing.balanceMinor).toBe(43_000);
      expect([ledger.moneyInMinor, ledger.moneyOutMinor]).toEqual([3_000, 0]);
    });
  });

  it("follows the Bank's running balance of an imported statement, between the computed balances", async () => {
    const bank = await createBank(t.ctx, { name: 'UBS' });
    const ubs = await createAccount(t.ctx, {
      bankId: bank.id,
      name: 'UBS current',
      currency: 'CHF',
      iban: 'CH6900235235123456010',
      kind: 'current',
      importFormat: 'ubs_csv',
      openingBalanceMinor: 845_035,
    });
    const file = 'ubs-chf-2025-10.csv';
    const content = readFileSync(
      path.join(import.meta.dirname, '../../../../test/fixtures/import/ubs', file),
    );
    const preview = await previewImport(t.ctx, { accountId: ubs.id, fileName: file, content });
    await commitImport(t.ctx, { previewId: preview.id });
    const computedOn = async (date: string) =>
      (await listAccountBalances(t.ctx, { date }))[0]!.balanceMinor;

    const ledger = await lastThirtyDays(ubs.id);

    expect(ledger.opening.balanceMinor).toBe(await computedOn('2025-10-01'));
    expect(ledger.closing.balanceMinor).toBe(await computedOn('2025-10-31'));
    // The UBS running balance ("Solde") at the end of a day is the last row's of that day.
    const endOfDay = (date: string) => ledger.rows.findLast((row) => row.date === date);
    expect(endOfDay('2025-10-15')?.balanceAfterMinor).toBe(701_290);
    expect(endOfDay('2025-10-24')?.balanceAfterMinor).toBe(1_332_065);
    expect(ledger.rows.at(-1)?.balanceAfterMinor).toBe(1_290_305);
    expect(ledger.closing.balanceMinor).toBe(1_290_305);
  });
});

describe('readLedger in CHF', () => {
  async function eurAccount(): Promise<Account> {
    const bank = await createBank(t.ctx, { name: 'Bank EUR' });
    return createAccount(t.ctx, {
      bankId: bank.id,
      name: 'Euro current',
      currency: 'EUR',
      iban: null,
      kind: 'current',
      importFormat: null,
      openingBalanceMinor: 100_000,
      openingDate: '2025-01-01',
    });
  }

  it("gives a non-CHF Account's opening and closing balances in CHF, with the rate used", async () => {
    const eur = await eurAccount();
    await createManualTransaction(t.ctx, {
      accountId: eur.id,
      bookingDate: '2025-10-10',
      amountMinor: 100_000,
      description: 'SALARY',
    });
    // No rate on the opening balance's date (1 October): the most recent earlier one counts.
    await seedEurRates(t.ctx, [
      ['2025-09-30', '0.93'],
      ['2025-10-31', '0.94'],
    ]);

    const ledger = await lastThirtyDays(eur.id);

    expect(ledger.opening.balanceMinor).toBe(100_000);
    expect(ledger.closing.balanceMinor).toBe(200_000);
    expect(ledger.chf).toEqual({
      opening: {
        amountMinor: 93_000,
        rate: { currency: 'EUR', date: '2025-10-01', rateDate: '2025-09-30', rateToChf: '0.93' },
      },
      closing: {
        amountMinor: 188_000,
        rate: { currency: 'EUR', date: '2025-10-31', rateDate: '2025-10-31', rateToChf: '0.94' },
      },
    });
  });

  it('gives no CHF value, never zero, where no FX rate exists on or before the date', async () => {
    const eur = await eurAccount();
    await seedEurRates(t.ctx, [['2025-10-15', '0.94']]);

    const ledger = await lastThirtyDays(eur.id);

    expect(ledger.chf?.opening).toBeNull();
    expect(ledger.chf?.closing).toMatchObject({ amountMinor: 94_000 });
  });

  it('gives no CHF duplicate for a CHF Account', async () => {
    const current = await account();
    await seedEurRates(t.ctx, [['2025-10-15', '0.94']]);

    const ledger = await lastThirtyDays(current.id);

    expect(ledger.chf).toBeNull();
  });
});
