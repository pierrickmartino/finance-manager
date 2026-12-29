import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import {
  importFile,
  importFixture,
  lastTwelveMonths,
  ledgerAccount,
  transactionRows,
} from '@test/support/ledger';
import { seedTransactions } from '@test/support/transactions';
import { createBank } from '../banks';
import { createManualTransaction } from '../transactions/manual';
import { createAccount } from '.';
import { listAccountBalances } from './balances';

/*
 * The Ledger's balances: opening, running and closing. Its rows' names and classification, its
 * Balance snapshots, months, Statement balances and Gaps, and CHF values have files of their own.
 */

const t = setupTestDatabase();

describe('readLedger', () => {
  it('reads the last 12 months between the opening and closing balances, oldest first', async () => {
    const current = await ledgerAccount(t.ctx);
    const [, oct5, oct20] = await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2024-10-15', amountMinor: -10_000, rawDescription: 'BEFORE' },
      { bookingDate: '2025-10-05', amountMinor: -2_500, rawDescription: 'COOP' },
      { bookingDate: '2025-10-20', amountMinor: 500_000, rawDescription: 'SALARY' },
      { bookingDate: '2025-11-02', amountMinor: -1_000, rawDescription: 'AFTER' },
    ]);

    const ledger = await lastTwelveMonths(t.ctx, current.id);

    expect(ledger.period).toEqual({ from: '2024-11-01', to: '2025-10-31' });
    expect(ledger.opening).toEqual({ date: '2024-10-31', balanceMinor: 90_000 });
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
    const current = await ledgerAccount(t.ctx);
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

    const ledger = await lastTwelveMonths(t.ctx, current.id);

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
      const current = await ledgerAccount(t.ctx, 'Current', {
        openingBalanceMinor: 100_000,
        openingDate: '2025-10-15',
      });
      const [oct10, oct15, oct20] = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-10-10', amountMinor: -500, rawDescription: 'BEFORE OPENING' },
        { bookingDate: '2025-10-15', amountMinor: -1_000, rawDescription: 'ON OPENING' },
        { bookingDate: '2025-10-20', amountMinor: 2_000, rawDescription: 'AFTER OPENING' },
      ]);

      const ledger = await lastTwelveMonths(t.ctx, current.id);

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
      const current = await ledgerAccount(t.ctx, 'Current', {
        openingBalanceMinor: 40_000,
        openingDate: '2024-11-01',
      });
      const [nov1] = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2024-11-01', amountMinor: -1_000, rawDescription: 'FIRST DAY' },
      ]);

      const ledger = await lastTwelveMonths(t.ctx, current.id);

      expect(ledger.opening).toEqual({ date: '2024-10-31', balanceMinor: 0 });
      expect(ledger.rows).toEqual([
        {
          kind: 'accountOpening',
          date: '2024-11-01',
          amountMinor: 40_000,
          balanceAfterMinor: 40_000,
        },
        expect.objectContaining({ kind: 'transaction', id: nov1, balanceAfterMinor: 39_000 }),
      ]);
      expect(ledger.closing.balanceMinor).toBe(39_000);
    });

    it('has the opening balance in the balance on top when the Account opened earlier', async () => {
      const current = await ledgerAccount(t.ctx, 'Current', {
        openingBalanceMinor: 40_000,
        openingDate: '2024-10-31',
      });
      await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2024-10-31', amountMinor: -1_000, rawDescription: 'OPENING DAY' },
      ]);

      const ledger = await lastTwelveMonths(t.ctx, current.id);

      expect(ledger.opening.balanceMinor).toBe(39_000);
      expect(ledger.rows).toEqual([]);
      expect(ledger.closing.balanceMinor).toBe(39_000);
    });
  });

  it('shows equal opening and closing balances over a quiet Period', async () => {
    const current = await ledgerAccount(t.ctx);
    await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2024-10-15', amountMinor: -10_000, rawDescription: 'BEFORE' },
      { bookingDate: '2025-11-02', amountMinor: -1_000, rawDescription: 'AFTER' },
    ]);

    const ledger = await lastTwelveMonths(t.ctx, current.id);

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
    await importFile(t.ctx, ubs, importFixture('ubs/ubs-chf-2025-10.csv'));
    const computedOn = async (date: string) =>
      (await listAccountBalances(t.ctx, { date }))[0]!.balanceMinor;

    const ledger = await lastTwelveMonths(t.ctx, ubs.id);

    expect(ledger.opening.balanceMinor).toBe(await computedOn(ledger.opening.date));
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
