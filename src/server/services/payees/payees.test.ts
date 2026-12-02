import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions } from '@test/support/transactions';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { getBatchSummaries, listHistory } from '../history';
import { getTransaction, listTransactions, splitTransaction } from '../transactions';
import { editClassification, getClassification } from '../transactions/classification';
import {
  countTransactionsWithPayee,
  createPayee,
  deletePayee,
  listPayees,
  mergePayees,
  renamePayee,
  updatePayeeWebsite,
} from '.';

const t = setupTestDatabase();

async function transactions(count: number): Promise<string[]> {
  const bank = await createBank(t.ctx, { name: 'UBS' });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name: 'Current',
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: 0,
  });
  return seedTransactions(
    t.ctx.db,
    account,
    Array.from({ length: count }, (_, n) => ({
      bookingDate: '2025-10-01',
      amountMinor: -100 * (n + 1),
      rawDescription: `shop ${n}`,
    })),
  );
}

/** Splits `id` in two Groceries lines, the first (all but 1 minor unit) naming `linePayeeId`. */
async function splitWithLinePayee(id: string, linePayeeId: string): Promise<void> {
  const { amountMinor } = await getTransaction(t.ctx, id);
  const group = await createCategoryGroup(t.ctx, {
    name: `Food ${Math.random()}`,
    type: 'expense',
  });
  const groceries = await createCategory(t.ctx, { groupId: group.id, name: 'Groceries' });
  await splitTransaction(t.ctx, id, [
    { amountMinor: amountMinor + 1, categoryId: groceries.id, payeeId: linePayeeId },
    { amountMinor: -1, categoryId: groceries.id },
  ]);
}

describe('Payees', () => {
  it('are created and listed by name with their Transaction counts', async () => {
    const [id] = await transactions(1);
    await createPayee(t.ctx, 'Migros');
    const coop = await createPayee(t.ctx, ' Coop ');
    await editClassification(t.ctx, id!, { payeeId: coop.id });

    expect(await listPayees(t.ctx)).toMatchObject([
      { name: 'Coop', transactionCount: 1 },
      { name: 'Migros', transactionCount: 0 },
    ]);
    await expect(createPayee(t.ctx, 'MIGROS')).rejects.toMatchObject({ code: 'conflict' });
    await expect(createPayee(t.ctx, '')).rejects.toMatchObject({ code: 'validation' });
  });

  it('a rename is followed by every Transaction, with one History entry', async () => {
    const ids = await transactions(2);
    const payee = await createPayee(t.ctx, 'MIGROS GENEVE');
    for (const id of ids) await editClassification(t.ctx, id, { payeeId: payee.id });

    await renamePayee(t.ctx, payee.id, 'Migros');

    for (const id of ids) {
      expect((await getClassification(t.ctx, id)).payee?.name).toBe('Migros');
    }
    const [entry] = await listHistory(t.ctx);
    expect(entry).toMatchObject({
      entityType: 'payee',
      field: 'name',
      before: 'MIGROS GENEVE',
      after: 'Migros',
    });
    expect(await listHistory(t.ctx, { batchId: entry!.batchId })).toHaveLength(1);
  });

  it('a merge moves every Transaction to the target and deletes the source, as one Batch', async () => {
    const [a, b, c] = await transactions(3);
    const source = await createPayee(t.ctx, 'Coop Pronto');
    const target = await createPayee(t.ctx, 'Coop');
    await editClassification(t.ctx, a!, { payeeId: source.id });
    await editClassification(t.ctx, b!, { payeeId: source.id });
    await editClassification(t.ctx, c!, { payeeId: target.id });

    const result = await mergePayees(t.ctx, source.id, target.id);

    expect(result.transactionCount).toBe(2);
    expect(await listPayees(t.ctx)).toMatchObject([{ name: 'Coop', transactionCount: 3 }]);
    expect(
      (await listTransactions(t.ctx, { payeeId: target.id })).transactions.map((tx) => tx.id),
    ).toHaveLength(3);
    const batch = await listHistory(t.ctx, { batchId: result.batchId });
    expect(batch.map((entry) => [entry.entityType, entry.field, entry.after])).toEqual(
      expect.arrayContaining([
        ['transaction', 'payee', 'Coop'],
        ['payee', 'name', null],
      ]),
    );
    expect(batch).toHaveLength(3);
    expect(await getBatchSummaries(t.ctx, [result.batchId])).toEqual({
      [result.batchId]: 'Merged Payee "Coop Pronto" into "Coop" (2 Transactions)',
    });
    // Locks are kept: a merge is not a classification decision
    expect((await getClassification(t.ctx, a!)).lockedFields).toEqual(['payee']);
  });

  it('refuses to merge a Payee into itself', async () => {
    const payee = await createPayee(t.ctx, 'Coop');
    await expect(mergePayees(t.ctx, payee.id, payee.id)).rejects.toMatchObject({
      code: 'validation',
    });
  });

  it('deletes an unused Payee and refuses one still in use', async () => {
    const [id] = await transactions(1);
    const used = await createPayee(t.ctx, 'Used');
    const unused = await createPayee(t.ctx, 'Unused');
    await editClassification(t.ctx, id!, { payeeId: used.id });

    await deletePayee(t.ctx, unused.id);
    await expect(deletePayee(t.ctx, used.id)).rejects.toMatchObject({ code: 'conflict' });
    expect((await listPayees(t.ctx)).map((payee) => payee.name)).toEqual(['Used']);
  });

  describe('named by Split lines (ADR-0006)', () => {
    it('count each Transaction with a line naming the Payee once', async () => {
      const [a, b] = await transactions(2);
      const coop = await createPayee(t.ctx, 'Coop');
      const migros = await createPayee(t.ctx, 'Migros');
      await editClassification(t.ctx, a!, { payeeId: migros.id });
      await splitWithLinePayee(a!, coop.id);
      await editClassification(t.ctx, b!, { payeeId: coop.id });
      await splitWithLinePayee(b!, coop.id);

      expect(await listPayees(t.ctx)).toMatchObject([
        { name: 'Coop', transactionCount: 2 },
        { name: 'Migros', transactionCount: 1 },
      ]);
      // The Payee list's total counts a Transaction once, under however many Payees it is.
      expect(await countTransactionsWithPayee(t.ctx)).toBe(2);
    });

    it('a merge moves the lines naming the source to the target, recorded in its Batch', async () => {
      const [a, b] = await transactions(2);
      const source = await createPayee(t.ctx, 'Coop Pronto');
      const target = await createPayee(t.ctx, 'Coop');
      const migros = await createPayee(t.ctx, 'Migros');
      await editClassification(t.ctx, a!, { payeeId: migros.id });
      await splitWithLinePayee(a!, source.id);
      await editClassification(t.ctx, b!, { payeeId: source.id });

      const result = await mergePayees(t.ctx, source.id, target.id);

      expect(result.transactionCount).toBe(2);
      expect((await getTransaction(t.ctx, a!)).splitLines.map((line) => line.payee?.name)).toEqual([
        'Coop',
        undefined,
      ]);
      expect((await getTransaction(t.ctx, a!)).payee?.name).toBe('Migros');
      const batch = await listHistory(t.ctx, { batchId: result.batchId });
      expect(batch.find((entry) => entry.entityId === a && entry.field === 'split')).toMatchObject({
        before: [expect.objectContaining({ payee: 'Coop Pronto' }), expect.anything()],
        after: [expect.objectContaining({ payee: 'Coop' }), expect.anything()],
      });
      expect(await getBatchSummaries(t.ctx, [result.batchId])).toEqual({
        [result.batchId]: 'Merged Payee "Coop Pronto" into "Coop" (2 Transactions)',
      });
    });

    it('a delete is refused while a line names the Payee, by the service and the database', async () => {
      const [id] = await transactions(1);
      const coop = await createPayee(t.ctx, 'Coop');
      await splitWithLinePayee(id!, coop.id);

      await expect(deletePayee(t.ctx, coop.id)).rejects.toMatchObject({
        code: 'conflict',
        message: expect.stringContaining('merge it into another Payee'),
      });
      await expect(t.ctx.db.query('DELETE FROM payee WHERE id = $1', [coop.id])).rejects.toThrow(
        /foreign key/,
      );
      expect((await listPayees(t.ctx)).map((payee) => payee.name)).toEqual(['Coop']);
    });
  });
});

describe("A Payee's website", () => {
  it('is none for a new Payee', async () => {
    expect(await createPayee(t.ctx, 'Netflix')).toMatchObject({ website: null });
  });

  it('is kept as its bare host name, and listed', async () => {
    const payee = await createPayee(t.ctx, 'Netflix');

    const updated = await updatePayeeWebsite(t.ctx, payee.id, {
      website: ' https://www.Netflix.com/ch-en/ ',
    });

    expect(updated).toEqual({ ...payee, website: 'netflix.com' });
    expect(await listPayees(t.ctx)).toEqual([updated]);
  });

  it('rejects what is not a web address, changing nothing', async () => {
    const payee = await createPayee(t.ctx, 'Netflix');

    await expect(
      updatePayeeWebsite(t.ctx, payee.id, { website: 'not a site' }),
    ).rejects.toMatchObject({ code: 'validation' });
    expect((await listPayees(t.ctx))[0]!.website).toBeNull();
  });

  it('can be set, changed and cleared, each change in History', async () => {
    const payee = await createPayee(t.ctx, 'Spotify');
    const before = await listHistory(t.ctx);

    await updatePayeeWebsite(t.ctx, payee.id, { website: 'spotify.com' });
    await updatePayeeWebsite(t.ctx, payee.id, { website: 'open.spotify.com' });
    await updatePayeeWebsite(t.ctx, payee.id, { website: '' });

    expect((await listPayees(t.ctx))[0]!.website).toBeNull();
    const entries = (await listHistory(t.ctx)).slice(0, -before.length);
    expect(
      entries.map((entry) => [entry.entityType, entry.field, entry.before, entry.after]),
    ).toEqual([
      ['payee', 'website', 'open.spotify.com', null],
      ['payee', 'website', 'spotify.com', 'open.spotify.com'],
      ['payee', 'website', null, 'spotify.com'],
    ]);
  });

  it('cannot be set on a Payee that does not exist', async () => {
    await expect(updatePayeeWebsite(t.ctx, 'nope', { website: 'x.com' })).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(
      updatePayeeWebsite(t.ctx, '00000000-0000-4000-8000-000000000000', { website: 'x.com' }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('passes to the target of a merge that has none, recorded in its Batch', async () => {
    const source = await createPayee(t.ctx, 'NETFLIX.COM');
    const target = await createPayee(t.ctx, 'Netflix');
    await updatePayeeWebsite(t.ctx, source.id, { website: 'netflix.com' });

    const result = await mergePayees(t.ctx, source.id, target.id);

    expect(await listPayees(t.ctx)).toMatchObject([{ name: 'Netflix', website: 'netflix.com' }]);
    const batch = await listHistory(t.ctx, { batchId: result.batchId });
    expect(batch.map((entry) => [entry.entityId, entry.field, entry.before, entry.after])).toEqual(
      expect.arrayContaining([
        [target.id, 'website', null, 'netflix.com'],
        [source.id, 'website', 'netflix.com', null],
      ]),
    );
  });

  it("is kept by the target of a merge that has one, over the source's", async () => {
    const source = await createPayee(t.ctx, 'Spotify AB');
    const target = await createPayee(t.ctx, 'Spotify');
    await updatePayeeWebsite(t.ctx, source.id, { website: 'spotify.se' });
    await updatePayeeWebsite(t.ctx, target.id, { website: 'spotify.com' });

    await mergePayees(t.ctx, source.id, target.id);

    expect(await listPayees(t.ctx)).toMatchObject([{ name: 'Spotify', website: 'spotify.com' }]);
  });
});
