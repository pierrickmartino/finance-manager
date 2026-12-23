import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { ledgerAccount } from '@test/support/ledger';
import { seedTransactions } from '@test/support/transactions';
import { createCategory, createCategoryGroup } from '../categories';
import { splitTransaction } from '../transactions';
import { editClassification } from '../transactions/classification';
import { linkTransfer, transactionSide } from '../transfers';
import { readLedgerSpending } from './ledger-spending';

/* An Account's spending over a Ledger's Period, line by line. */

const t = setupTestDatabase();
const OCTOBER = { from: '2025-10-01', to: '2025-10-31' };

async function category(name: string, type: 'expense' | 'income' | 'capital' = 'expense') {
  const group = await createCategoryGroup(t.ctx, { name: `Group ${name}`, type });
  return createCategory(t.ctx, { groupId: group.id, name });
}

describe('readLedgerSpending', () => {
  it('reads Expense lines, refunds included, and Unclassified money out', async () => {
    const current = await ledgerAccount(t.ctx);
    const [bought, refunded, , , salary] = await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-05', amountMinor: -2_500, rawDescription: 'COOP' },
      { bookingDate: '2025-10-06', amountMinor: 500, rawDescription: 'COOP REFUND' },
      { bookingDate: '2025-10-07', amountMinor: -900, rawDescription: 'UNKNOWN' },
      { bookingDate: '2025-10-08', amountMinor: 700, rawDescription: 'UNKNOWN IN' },
      { bookingDate: '2025-10-25', amountMinor: 9_000, rawDescription: 'SALARY' },
      { bookingDate: '2025-11-01', amountMinor: -100, rawDescription: 'LATER' },
    ]);
    const groceries = await category('Groceries');
    const wages = await category('Wages', 'income');
    await editClassification(t.ctx, bought!, { categoryId: groceries.id, payeeName: 'Coop' });
    await editClassification(t.ctx, refunded!, { categoryId: groceries.id });
    await editClassification(t.ctx, salary!, { categoryId: wages.id });

    const lines = await readLedgerSpending(t.ctx, current.id, OCTOBER);

    expect(lines[0]).toMatchObject({ categoryId: groceries.id, groupName: 'Group Groceries' });
    expect(lines.map((line) => [line.name, line.categoryName, line.amountMinor])).toEqual([
      ['Coop', 'Groceries', -2_500],
      ['COOP REFUND', 'Groceries', 500],
      ['UNKNOWN', null, -900],
    ]);
  });

  it('counts a Split by its own lines', async () => {
    const current = await ledgerAccount(t.ctx);
    const [split] = await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-05', amountMinor: -3_000, rawDescription: 'MIGROS' },
    ]);
    const groceries = await category('Groceries');
    const home = await category('Home');
    await splitTransaction(t.ctx, split!, [
      { amountMinor: -2_000, categoryId: groceries.id },
      { amountMinor: -1_000, categoryId: home.id },
    ]);

    const lines = await readLedgerSpending(t.ctx, current.id, OCTOBER);

    expect(lines.map((line) => [line.transactionId, line.categoryName, line.amountMinor])).toEqual([
      [split, 'Groceries', -2_000],
      [split, 'Home', -1_000],
    ]);
  });

  it('leaves out Transfers and other Accounts', async () => {
    const current = await ledgerAccount(t.ctx);
    const savings = await ledgerAccount(t.ctx, 'Savings');
    const [out] = await seedTransactions(t.ctx.db, current, [
      { bookingDate: '2025-10-05', amountMinor: -3_000, rawDescription: 'TO SAVINGS' },
    ]);
    const [into] = await seedTransactions(t.ctx.db, savings, [
      { bookingDate: '2025-10-05', amountMinor: 3_000, rawDescription: 'FROM CURRENT' },
      { bookingDate: '2025-10-06', amountMinor: -100, rawDescription: 'FEE' },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(out!), transactionSide(into!)] });

    expect(await readLedgerSpending(t.ctx, current.id, OCTOBER)).toEqual([]);
  });
});
