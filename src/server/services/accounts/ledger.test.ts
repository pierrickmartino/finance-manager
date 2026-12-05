import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions } from '@test/support/transactions';
import { seedEurRates } from '@test/support/fx';
import { recordBalanceSnapshot } from '../balance-snapshots';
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
import type { UploadedFile } from '../imports';
import { archiveAccount } from '.';
import type { LedgerStatementBalanceRow } from './ledger';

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

  describe('an Account with no Transactions', () => {
    it('lists its Balance snapshots in the Period, each with the change since the one before', async () => {
      const loan = await account('Loan', {
        openingBalanceMinor: -500_000,
        openingDate: '2025-01-01',
      });
      await recordBalanceSnapshot(t.ctx, {
        accountId: loan.id,
        date: '2025-09-30',
        balanceMinor: -400_000,
      });
      const oct10 = await recordBalanceSnapshot(t.ctx, {
        accountId: loan.id,
        date: '2025-10-10',
        balanceMinor: -390_000,
      });
      const oct25 = await recordBalanceSnapshot(t.ctx, {
        accountId: loan.id,
        date: '2025-10-25',
        balanceMinor: -395_000,
      });
      await recordBalanceSnapshot(t.ctx, {
        accountId: loan.id,
        date: '2025-11-05',
        balanceMinor: -380_000,
      });

      const ledger = await lastThirtyDays(loan.id);

      expect(ledger.mode).toBe('snapshots');
      expect(ledger.opening).toEqual({ date: '2025-10-01', balanceMinor: -400_000 });
      expect(ledger.rows).toEqual([
        {
          kind: 'snapshot',
          id: oct10.id,
          date: '2025-10-10',
          amountMinor: 10_000,
          balanceAfterMinor: -390_000,
        },
        {
          kind: 'snapshot',
          id: oct25.id,
          date: '2025-10-25',
          amountMinor: -5_000,
          balanceAfterMinor: -395_000,
        },
      ]);
      expect(ledger.closing).toEqual({ date: '2025-10-31', balanceMinor: -395_000 });
    });

    it('opens on its opening balance when no Balance snapshot comes before the Period', async () => {
      const loan = await account('Loan', {
        openingBalanceMinor: -500_000,
        openingDate: '2025-01-01',
      });
      const oct10 = await recordBalanceSnapshot(t.ctx, {
        accountId: loan.id,
        date: '2025-10-10',
        balanceMinor: -490_000,
      });

      const ledger = await lastThirtyDays(loan.id);

      expect(ledger.opening.balanceMinor).toBe(-500_000);
      expect(ledger.rows).toEqual([
        expect.objectContaining({ kind: 'snapshot', id: oct10.id, amountMinor: 10_000 }),
      ]);
      expect(ledger.closing.balanceMinor).toBe(-490_000);
    });

    it('lists its opening balance before its first Balance snapshot when it opened in the Period', async () => {
      const loan = await account('Loan', {
        openingBalanceMinor: -500_000,
        openingDate: '2025-10-05',
      });
      await recordBalanceSnapshot(t.ctx, {
        accountId: loan.id,
        date: '2025-10-20',
        balanceMinor: -495_000,
      });

      const ledger = await lastThirtyDays(loan.id);

      expect(ledger.opening.balanceMinor).toBe(0);
      expect(
        ledger.rows.map((row) =>
          'amountMinor' in row ? [row.kind, row.amountMinor, row.balanceAfterMinor] : [row.kind],
        ),
      ).toEqual([
        ['accountOpening', -500_000, -500_000],
        ['snapshot', 5_000, -495_000],
      ]);
    });

    it('is empty without Balance snapshots either, keeping its opening balance', async () => {
      const fresh = await account('Fresh', {
        openingBalanceMinor: 25_000,
        openingDate: '2025-01-01',
      });

      const ledger = await lastThirtyDays(fresh.id);

      expect(ledger.mode).toBe('empty');
      expect(ledger.rows).toEqual([]);
      expect(ledger.opening.balanceMinor).toBe(25_000);
      expect(ledger.closing.balanceMinor).toBe(25_000);
    });
  });

  it('shows equal opening and closing balances over a quiet Period', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-09-15', amountMinor: -10_000, rawDescription: 'BEFORE' },
      { bookingDate: '2025-11-02', amountMinor: -1_000, rawDescription: 'AFTER' },
    ]);

    const ledger = await lastThirtyDays(current.id);

    expect(ledger.mode).toBe('transactions');
    expect(ledger.rows).toEqual([]);
    expect(ledger.opening.balanceMinor).toBe(90_000);
    expect(ledger.closing.balanceMinor).toBe(90_000);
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
    const rows = transactionRows(ledger);
    const endOfDay = (date: string) => rows.findLast((row) => row.date === date);
    expect(endOfDay('2025-10-15')?.balanceAfterMinor).toBe(701_290);
    expect(endOfDay('2025-10-24')?.balanceAfterMinor).toBe(1_332_065);
    expect(rows.at(-1)?.balanceAfterMinor).toBe(1_290_305);
    expect(ledger.closing.balanceMinor).toBe(1_290_305);
  });
});

describe('readLedger: Statement balances and Gaps', () => {
  const BCGE_OCTOBER = 'bcge/bcge-chf-2025-10.xml';

  /** A BCGE Account opening at CHF 15'230.40, the October statement's opening balance. */
  async function bcgeAccount(): Promise<Account> {
    const bank = await createBank(t.ctx, { name: 'BCGE' });
    return createAccount(t.ctx, {
      bankId: bank.id,
      name: 'BCGE current',
      currency: 'CHF',
      iban: 'CH3400788000050012345',
      kind: 'current',
      importFormat: 'camt053',
      openingBalanceMinor: 1_523_040,
    });
  }

  async function importFile(target: Account, file: UploadedFile): Promise<void> {
    const preview = await previewImport(t.ctx, { accountId: target.id, ...file });
    await commitImport(t.ctx, { previewId: preview.id });
  }

  function fixture(name: string): UploadedFile {
    const content = readFileSync(
      path.join(import.meta.dirname, '../../../../test/fixtures/import', name),
    );
    return { fileName: path.basename(name), content };
  }

  /** A CHF CAMT.053 statement covering `from` to `to`, with one CHF 1 debit booked on `from`. */
  function periodFile(target: Account, from: string, to: string): UploadedFile {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
  <BkToCstmrStmt><Stmt>
    <FrToDt><FrDtTm>${from}T00:00:00</FrDtTm><ToDtTm>${to}T23:59:59</ToDtTm></FrToDt>
    <Acct><Id><IBAN>${target.iban}</IBAN></Id><Ccy>CHF</Ccy></Acct>
    <Ntry>
      <Amt Ccy="CHF">1.00</Amt><CdtDbtInd>DBIT</CdtDbtInd>
      <Sts><Cd>BOOK</Cd></Sts>
      <BookgDt><DtTm>${from}T10:00:00</DtTm></BookgDt>
      <AcctSvcrRef>REF-${from}</AcctSvcrRef>
      <AddtlNtryInf>Paiement</AddtlNtryInf>
    </Ntry>
  </Stmt></BkToCstmrStmt>
</Document>`;
    return { fileName: `${from}.xml`, content: new TextEncoder().encode(xml) };
  }

  const statementRows = (ledger: Ledger): LedgerStatementBalanceRow[] =>
    ledger.rows.filter((row): row is LedgerStatementBalanceRow => row.kind === 'statementBalance');

  it("stands an agreeing Import closing balance after its day's Transactions, unflagged", async () => {
    const bcge = await bcgeAccount();
    await importFile(bcge, fixture(BCGE_OCTOBER));

    const ledger = await lastThirtyDays(bcge.id);

    expect(ledger.rows.at(-2)).toMatchObject({ kind: 'transaction', date: '2025-10-31' });
    expect(ledger.rows.at(-1)).toEqual({
      kind: 'statementBalance',
      date: '2025-10-31',
      source: 'import',
      balanceMinor: 1_690_815,
      computedMinor: 1_690_815,
      differenceMinor: 0,
      isMismatch: false,
    });
    expect(ledger.closing.balanceMinor).toBe(1_690_815);
  });

  it('flags a disagreeing Statement balance with the difference, the running balance unaffected', async () => {
    const bcge = await bcgeAccount();
    await importFile(bcge, fixture(BCGE_OCTOBER));
    await createManualTransaction(t.ctx, {
      accountId: bcge.id,
      bookingDate: '2025-10-20',
      amountMinor: -450,
      description: 'Coffee',
    });

    const ledger = await lastThirtyDays(bcge.id);

    expect(statementRows(ledger)).toEqual([
      expect.objectContaining({
        date: '2025-10-31',
        balanceMinor: 1_690_815,
        computedMinor: 1_690_365,
        differenceMinor: -450,
        isMismatch: true,
      }),
    ]);
    expect(transactionRows(ledger).at(-1)!.balanceAfterMinor).toBe(1_690_365);
    expect(ledger.closing.balanceMinor).toBe(1_690_365);
  });

  it('stands a Balance snapshot of an Account with Transactions as a Statement balance', async () => {
    const current = await account();
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-10', amountMinor: -5_000, rawDescription: 'COOP' },
      { bookingDate: '2025-10-12', amountMinor: -1_000, rawDescription: 'MIGROS' },
    ]);
    await recordBalanceSnapshot(t.ctx, {
      accountId: current.id,
      date: '2025-10-10',
      balanceMinor: 96_000,
    });
    await recordBalanceSnapshot(t.ctx, {
      accountId: current.id,
      date: '2025-09-30',
      balanceMinor: 100_000,
    });

    const ledger = await lastThirtyDays(current.id);

    expect(ledger.rows.map((row) => [row.kind, row.date])).toEqual([
      ['transaction', '2025-10-10'],
      ['statementBalance', '2025-10-10'],
      ['transaction', '2025-10-12'],
    ]);
    expect(statementRows(ledger)[0]).toEqual({
      kind: 'statementBalance',
      date: '2025-10-10',
      source: 'snapshot',
      balanceMinor: 96_000,
      computedMinor: 95_000,
      differenceMinor: -1_000,
      isMismatch: true,
    });
    expect(transactionRows(ledger).map((row) => row.balanceAfterMinor)).toEqual([95_000, 94_000]);
  });

  it('stands a Gap crossing the Period start at its days, clipped to the Period', async () => {
    const bcge = await bcgeAccount();
    await importFile(bcge, periodFile(bcge, '2025-09-01', '2025-09-20'));
    await importFile(bcge, periodFile(bcge, '2025-10-11', '2025-10-31'));

    const ledger = await lastThirtyDays(bcge.id);

    expect(ledger.rows.map((row) => [row.kind, row.date])).toEqual([
      ['gap', '2025-10-02'],
      ['transaction', '2025-10-11'],
    ]);
    expect(ledger.rows[0]).toEqual({
      kind: 'gap',
      date: '2025-10-02',
      from: '2025-10-02',
      to: '2025-10-10',
    });
  });

  it("still stands an archived Account's Statement balances and Gaps", async () => {
    const bcge = await bcgeAccount();
    await importFile(bcge, fixture(BCGE_OCTOBER));
    await importFile(bcge, periodFile(bcge, '2025-11-05', '2025-11-30'));
    await archiveAccount(t.ctx, bcge.id);

    const ledger = await readLedger(t.ctx, {
      accountId: bcge.id,
      preset: 'rolling-60-days',
      today: '2025-11-30',
    });

    expect(statementRows(ledger).map((row) => row.date)).toEqual(['2025-10-31']);
    expect(ledger.rows.filter((row) => row.kind === 'gap')).toEqual([
      { kind: 'gap', date: '2025-11-01', from: '2025-11-01', to: '2025-11-04' },
    ]);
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

  it("values a snapshot-only Account's balances in CHF too", async () => {
    const eur = await eurAccount();
    await recordBalanceSnapshot(t.ctx, {
      accountId: eur.id,
      date: '2025-10-20',
      balanceMinor: 300_000,
    });
    await seedEurRates(t.ctx, [
      ['2025-09-30', '0.93'],
      ['2025-10-31', '0.94'],
    ]);

    const ledger = await lastThirtyDays(eur.id);

    expect(ledger.mode).toBe('snapshots');
    expect(ledger.chf?.opening).toMatchObject({ amountMinor: 93_000 });
    expect(ledger.chf?.closing).toMatchObject({ amountMinor: 282_000 });
  });

  it('gives no CHF duplicate for a CHF Account', async () => {
    const current = await account();
    await seedEurRates(t.ctx, [['2025-10-15', '0.94']]);

    const ledger = await lastThirtyDays(current.id);

    expect(ledger.chf).toBeNull();
  });
});
