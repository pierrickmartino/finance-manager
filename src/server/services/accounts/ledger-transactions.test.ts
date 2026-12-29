import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { lastTwelveMonths, ledgerAccount, transactionRows } from '@test/support/ledger';
import { seedTransactions } from '@test/support/transactions';
import { createCategory, createCategoryGroup } from '../categories';
import { splitTransaction } from '../transactions';
import { editClassification } from '../transactions/classification';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';

/* A Ledger row's Transaction: its name and how it is classified. */

const t = setupTestDatabase();

describe('readLedger: Transaction rows', () => {
  it('names each row by its Payee, else by its raw description', async () => {
    const current = await ledgerAccount(t.ctx);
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

    const ledger = await lastTwelveMonths(t.ctx, current.id);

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
      const current = await ledgerAccount(t.ctx);
      const [groceriesRow, unclassified] = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-10-05', amountMinor: -2_500, rawDescription: 'COOP' },
        { bookingDate: '2025-10-06', amountMinor: -900, rawDescription: 'UNKNOWN' },
      ]);
      const groceries = await category('Groceries');
      await editClassification(t.ctx, groceriesRow!, { categoryId: groceries.id });

      const ledger = await lastTwelveMonths(t.ctx, current.id);

      expect(transactionRows(ledger).map((row) => [row.id, row.classification])).toEqual([
        [groceriesRow, { kind: 'category', name: 'Groceries' }],
        [unclassified, { kind: 'unclassified' }],
      ]);
    });

    it('shows a Split Transaction as one row with its whole amount and its number of lines', async () => {
      const current = await ledgerAccount(t.ctx);
      const [split] = await seedTransactions(t.ctx.db, current, [
        { bookingDate: '2025-10-05', amountMinor: -15_000, rawDescription: 'MANOR' },
      ]);
      const [food, home] = [await category('Food'), await category('Home')];
      await splitTransaction(t.ctx, split!, [
        { amountMinor: -10_000, categoryId: food.id },
        { amountMinor: -5_000, categoryId: home.id },
      ]);

      const ledger = await lastTwelveMonths(t.ctx, current.id);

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
      const current = await ledgerAccount(t.ctx, 'Current');
      const savings = await ledgerAccount(t.ctx, 'Savings');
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

      const ledger = await lastTwelveMonths(t.ctx, current.id);

      expect(transactionRows(ledger).map((row) => row.classification)).toEqual([
        { kind: 'transfer', direction: 'to', accountName: 'Savings' },
        { kind: 'transfer', direction: 'from', accountName: 'Savings' },
      ]);
    });

    it('names the Account of a Split line on the other side of a Transfer', async () => {
      const current = await ledgerAccount(t.ctx, 'Current');
      const savings = await ledgerAccount(t.ctx, 'Savings');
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
        await lastTwelveMonths(t.ctx, current.id),
        await lastTwelveMonths(t.ctx, savings.id),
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
});
