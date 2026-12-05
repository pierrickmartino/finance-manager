import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import {
  importFile as importInto,
  importFixture,
  lastThirtyDays,
  ledgerAccount,
  transactionRows,
} from '@test/support/ledger';
import { seedTransactions } from '@test/support/transactions';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import type { UploadedFile } from '../imports';
import { createManualTransaction } from '../transactions/manual';
import { archiveAccount, createAccount, type Account } from '.';
import { readLedger, type Ledger, type LedgerStatementBalanceRow } from './ledger';

/* The checks a Ledger stands at their days: Statement balances and Gaps. */

const t = setupTestDatabase();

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

  const importFile = (target: Account, file: UploadedFile) => importInto(t.ctx, target, file);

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
    await importFile(bcge, importFixture(BCGE_OCTOBER));

    const ledger = await lastThirtyDays(t.ctx, bcge.id);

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
    await importFile(bcge, importFixture(BCGE_OCTOBER));
    await createManualTransaction(t.ctx, {
      accountId: bcge.id,
      bookingDate: '2025-10-20',
      amountMinor: -450,
      description: 'Coffee',
    });

    const ledger = await lastThirtyDays(t.ctx, bcge.id);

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
    const current = await ledgerAccount(t.ctx);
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

    const ledger = await lastThirtyDays(t.ctx, current.id);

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

    const ledger = await lastThirtyDays(t.ctx, bcge.id);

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

  it("stands Statement balances and Gaps in their months, outside the months' money", async () => {
    const bcge = await bcgeAccount();
    await importFile(bcge, importFixture(BCGE_OCTOBER));
    await importFile(bcge, periodFile(bcge, '2025-11-05', '2025-11-30'));

    const ledger = await readLedger(t.ctx, {
      accountId: bcge.id,
      preset: 'rolling-60-days',
      today: '2025-11-30',
    });

    const [october, november] = ledger.months;
    expect(ledger.months.map((month) => month.key)).toEqual(['2025-10', '2025-11']);
    expect(october!.rows.filter((row) => row.kind === 'statementBalance')).toEqual([
      expect.objectContaining({ date: '2025-10-31', source: 'import' }),
    ]);
    expect(october!.rows.some((row) => row.kind === 'gap')).toBe(false);
    expect(november!.rows[0]).toEqual({
      kind: 'gap',
      date: '2025-11-01',
      from: '2025-11-01',
      to: '2025-11-04',
    });
    expect(november!.rows.some((row) => row.kind === 'statementBalance')).toBe(false);
    expect(ledger.months.flatMap((month) => month.rows)).toEqual(ledger.rows);
    for (const month of ledger.months) {
      const amounts = month.rows.flatMap((row) =>
        row.kind === 'transaction' ? [row.amountMinor] : [],
      );
      expect([month.moneyInMinor, month.moneyOutMinor]).toEqual([
        amounts.filter((minor) => minor > 0).reduce((sum, minor) => sum + minor, 0),
        amounts.filter((minor) => minor < 0).reduce((sum, minor) => sum + minor, 0),
      ]);
    }
    expect(ledger.moneyInMinor).toBe(october!.moneyInMinor + november!.moneyInMinor);
    expect(ledger.moneyOutMinor).toBe(october!.moneyOutMinor + november!.moneyOutMinor);
    expect(november!.closing).toEqual(ledger.closing);
  });

  it('stands a Gap crossing the Period start in the first month, clipped to the Period', async () => {
    const bcge = await bcgeAccount();
    await importFile(bcge, periodFile(bcge, '2025-09-01', '2025-09-20'));
    await importFile(bcge, periodFile(bcge, '2025-10-11', '2025-10-24'));

    const ledger = await readLedger(t.ctx, {
      accountId: bcge.id,
      preset: 'rolling-30-days',
      today: '2025-10-24',
    });

    expect(ledger.period).toEqual({ from: '2025-09-25', to: '2025-10-24' });
    const [september, october] = ledger.months;
    expect(september!.rows).toEqual([
      { kind: 'gap', date: '2025-09-25', from: '2025-09-25', to: '2025-10-10' },
    ]);
    expect([september!.moneyInMinor, september!.moneyOutMinor]).toEqual([0, 0]);
    expect(september!.closing.balanceMinor).toBe(ledger.opening.balanceMinor);
    expect(october!.rows.map((row) => [row.kind, row.date])).toEqual([
      ['transaction', '2025-10-11'],
    ]);
    expect([october!.moneyInMinor, october!.moneyOutMinor]).toEqual([0, -100]);
  });

  it("still stands an archived Account's Statement balances and Gaps", async () => {
    const bcge = await bcgeAccount();
    await importFile(bcge, importFixture(BCGE_OCTOBER));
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
