import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions } from '@test/support/transactions';
import { createAccount, type Account } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { exportTransactionsCsv } from '../export';
import { createPayee, listPayees } from '../payees';
import { createTag } from '../tags';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import { bulkEditClassification } from './bulk-edit';
import { editClassification } from './classification';
import { splitTransaction } from './split';
import { getClassification, listTransactions, type TransactionQuery } from '.';

/**
 * What split Transactions count for under the Tag, Payee and Category filters: their Split lines
 * meeting all of them, in the list's rows and totals as in the CSV export (issue #514).
 */

const t = setupTestDatabase();

const AMOUNT_COLUMN = 5;

async function openAccount(name: string): Promise<Account> {
  const bank = await createBank(t.ctx, { name: `Bank of ${name}` });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name,
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: 0,
  });
}

/** A CHF 400 Transaction, two Categories, two Tags and two Payees, nothing classified yet. */
async function seedPurchase() {
  const account = await openAccount('Current');
  const [id] = await seedTransactions(t.ctx.db, account, [
    { bookingDate: '2025-10-01', amountMinor: -40000, rawDescription: 'JUMBO' },
  ]);
  const group = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
  return {
    id: id!,
    works: await createCategory(t.ctx, { groupId: group.id, name: 'Works' }),
    food: await createCategory(t.ctx, { groupId: group.id, name: 'Groceries' }),
    renovation: await createTag(t.ctx, 'Renovation'),
    coop: await createPayee(t.ctx, 'Coop'),
    migros: await createPayee(t.ctx, 'Migros'),
  };
}

/** A CHF 400 payment to BCGE tagged "Renovation": CHF 300 linked as a Transfer, CHF 100 interest. */
async function seedMortgagePayment() {
  const { id, works, renovation, migros } = await seedPurchase();
  const [credit] = await seedTransactions(t.ctx.db, await openAccount('Loan'), [
    { bookingDate: '2025-10-02', amountMinor: 30000, rawDescription: 'AMORTISATION' },
  ]);
  await editClassification(t.ctx, id, { payeeId: migros.id, tagIds: [renovation.id] });
  const split = await splitTransaction(t.ctx, id, [
    { amountMinor: -30000, categoryId: works.id },
    { amountMinor: -10000, categoryId: works.id },
  ]);
  await linkTransfer(t.ctx, {
    sides: [splitLineSide(split.splitLines[0]!.id), transactionSide(credit!)],
  });
  return { id, renovation, migros };
}

/** The sum of the export's Amount column; the seeded texts hold no separator or quote. */
async function exportedMinor(filter: TransactionQuery): Promise<number> {
  let text = '';
  for await (const chunk of exportTransactionsCsv(t.ctx, filter)) text += chunk;
  const rows = text.trimEnd().split('\r\n').slice(1);
  return rows.reduce(
    (sum, row) => sum + Math.round(Number(row.split(';')[AMOUNT_COLUMN]) * 100),
    0,
  );
}

/** The list's rows and total under a filter, checking that the total is the export's. */
async function listed(filter: TransactionQuery) {
  const page = await listTransactions(t.ctx, filter);
  const totalMinor = page.totals.reduce((sum, { amountMinor }) => sum + amountMinor, 0);
  expect(await exportedMinor(filter)).toBe(totalMinor);
  expect(page.total).toBe(page.transactions.length);
  return {
    totalMinor,
    rows: page.transactions.map((tx) => [tx.id, tx.matchingSplitAmountMinor]),
  };
}

describe('totals of split Transactions under a Tag filter', () => {
  it('counts only the line carrying the Tag', async () => {
    const { id, works, renovation } = await seedPurchase();
    await splitTransaction(t.ctx, id, [
      { amountMinor: -30000, categoryId: works.id, tagIds: [renovation.id] },
      { amountMinor: -10000, categoryId: works.id },
    ]);

    expect(await listed({ tagId: renovation.id })).toEqual({
      totalMinor: -30000,
      rows: [[id, -30000]],
    });
  });

  it('counts every line when the Transaction carries the Tag', async () => {
    const { id, works, renovation } = await seedPurchase();
    await editClassification(t.ctx, id, { tagIds: [renovation.id] });
    await splitTransaction(t.ctx, id, [
      { amountMinor: -30000, categoryId: works.id },
      { amountMinor: -10000, categoryId: works.id },
    ]);

    expect(await listed({ tagId: renovation.id })).toEqual({
      totalMinor: -40000,
      rows: [[id, -40000]],
    });
  });

  it('counts an unsplit Transaction whole', async () => {
    const { id, renovation } = await seedPurchase();
    await editClassification(t.ctx, id, { tagIds: [renovation.id] });

    expect(await listed({ tagId: renovation.id })).toEqual({
      totalMinor: -40000,
      rows: [[id, null]],
    });
  });

  it('counts a Transfer line, unless Transfers are excluded', async () => {
    const { id, renovation } = await seedMortgagePayment();

    expect(await listed({ tagId: renovation.id })).toEqual({
      totalMinor: -40000,
      rows: [[id, -40000]],
    });
    expect(await listed({ tagId: renovation.id, transfer: 'exclude' })).toEqual({
      totalMinor: -10000,
      rows: [[id, -10000]],
    });
  });
});

describe('totals of split Transactions under a Payee filter', () => {
  it('counts a line naming the Payee, and one inheriting it under the other Payee', async () => {
    const { id, food, coop, migros } = await seedPurchase();
    await editClassification(t.ctx, id, { payeeId: migros.id });
    await splitTransaction(t.ctx, id, [
      { amountMinor: -30000, categoryId: food.id, payeeId: coop.id },
      { amountMinor: -10000, categoryId: food.id },
    ]);

    expect(await listed({ payeeId: coop.id })).toEqual({
      totalMinor: -30000,
      rows: [[id, -30000]],
    });
    expect(await listed({ payeeId: migros.id })).toEqual({
      totalMinor: -10000,
      rows: [[id, -10000]],
    });
  });

  it('leaves out a Transaction whose lines all name other Payees, though it uses its own', async () => {
    const { id, food, coop, migros } = await seedPurchase();
    await editClassification(t.ctx, id, { payeeId: migros.id });
    await splitTransaction(t.ctx, id, [
      { amountMinor: -30000, categoryId: food.id, payeeId: coop.id },
      { amountMinor: -10000, categoryId: food.id, payeeId: coop.id },
    ]);

    expect(await listed({ payeeId: migros.id })).toEqual({ totalMinor: 0, rows: [] });
    expect((await listPayees(t.ctx)).find(({ id }) => id === migros.id)).toMatchObject({
      transactionCount: 1,
    });
  });

  it('never counts a Transfer line, which has no Payee', async () => {
    const { id, migros } = await seedMortgagePayment();

    expect(await listed({ payeeId: migros.id })).toEqual({
      totalMinor: -10000,
      rows: [[id, -10000]],
    });
  });
});

describe('totals of split Transactions under several filters', () => {
  /** CHF 300 of tagged works at Coop, CHF 100 of untagged groceries at Migros. */
  async function seedMixedSplit() {
    const seeded = await seedPurchase();
    const { id, works, food, renovation, coop, migros } = seeded;
    await editClassification(t.ctx, id, { payeeId: migros.id });
    await splitTransaction(t.ctx, id, [
      { amountMinor: -20000, categoryId: works.id, tagIds: [renovation.id], payeeId: coop.id },
      { amountMinor: -10000, categoryId: food.id, tagIds: [renovation.id] },
      { amountMinor: -10000, categoryId: works.id },
    ]);
    return seeded;
  }

  it('counts only the lines meeting all of them', async () => {
    const { id, works, renovation, coop } = await seedMixedSplit();

    expect(await listed({ tagId: renovation.id, categoryId: works.id, payeeId: coop.id })).toEqual({
      totalMinor: -20000,
      rows: [[id, -20000]],
    });
    expect(await listed({ tagId: renovation.id, categoryId: works.id })).toEqual({
      totalMinor: -20000,
      rows: [[id, -20000]],
    });
  });

  it('leaves out a Transaction whose lines each meet only some of them', async () => {
    const { food, coop } = await seedMixedSplit();

    expect(await listed({ categoryId: food.id, payeeId: coop.id })).toEqual({
      totalMinor: 0,
      rows: [],
    });
  });

  it('leaves such a Transaction out of a Bulk edit of every match', async () => {
    const { id, food, coop } = await seedMixedSplit();
    const garden = await createTag(t.ctx, 'Garden');
    const filter = { categoryId: food.id, payeeId: coop.id };

    const edit = bulkEditClassification(t.ctx, { filter, changes: { addTagIds: [garden.id] } });

    await expect(edit).rejects.toThrow('Select at least one Transaction');
    expect((await getClassification(t.ctx, id)).tags).toEqual([]);
  });
});
