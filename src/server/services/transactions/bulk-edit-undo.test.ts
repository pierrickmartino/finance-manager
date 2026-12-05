import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions, type SeedTransaction } from '@test/support/transactions';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { getBatchSummaries } from '../history';
import { deleteTag } from '../tags';
import { bulkEditClassification } from './bulk-edit';
import { undoBulkEdit, UNDO_WINDOW_HOURS } from './bulk-edit-undo';
import { editClassification, getClassification } from './classification';
import { listUnclassifiedGroups } from './unclassified';

const t = setupTestDatabase();

async function seed(rows: SeedTransaction[]): Promise<string[]> {
  const bank = await createBank(t.ctx, { name: `Bank ${Math.random()}` });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name: 'Current',
    currency: 'CHF',
    iban: null,
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: 0,
  });
  return seedTransactions(t.ctx.db, account, rows);
}

const row = (rawDescription: string): SeedTransaction => ({
  bookingDate: '2025-10-03',
  amountMinor: -1000,
  rawDescription,
});

async function groceries() {
  const group = await createCategoryGroup(t.ctx, { name: 'Food', type: 'expense' });
  return createCategory(t.ctx, { groupId: group.id, name: 'Groceries' });
}

describe('undo of a bulk edit', () => {
  it('puts back the Payee, Category, locks and Tags, and the group with them', async () => {
    const [migros1, migros2] = await seed([row('MIGROS'), row('MIGROS')]);
    await editClassification(t.ctx, migros1!, { payeeName: 'Old', tagNames: ['Kept'] });
    const before = await getClassification(t.ctx, migros1!);
    const category = await groceries();
    const edit = await bulkEditClassification(t.ctx, {
      groupKey: 'migros',
      changes: { payeeName: 'Migros', categoryId: category.id, addTagNames: ['Food'] },
    });

    const undo = await undoBulkEdit(t.ctx, edit.batchId);

    expect(undo.count).toBe(2);
    expect(await getClassification(t.ctx, migros1!)).toEqual(before);
    expect(await getClassification(t.ctx, migros2!)).toMatchObject({
      payee: null,
      category: null,
      tags: [],
      lockedFields: [],
    });
    expect((await listUnclassifiedGroups(t.ctx)).groups.map((group) => group.key)).toEqual([
      'migros',
    ]);
    expect(await getBatchSummaries(t.ctx, [undo.batchId])).toEqual({
      [undo.batchId]: 'Undid a Bulk edit: 2 Transactions put back',
    });
  });

  it('puts back a Tag the edit removed, with its source', async () => {
    const [id] = await seed([row('A')]);
    await editClassification(t.ctx, id!, { tagNames: ['Trip'] });
    const { tags } = await getClassification(t.ctx, id!);
    const edit = await bulkEditClassification(t.ctx, {
      transactionIds: [id!],
      changes: { removeTagIds: [tags[0]!.id] },
    });

    await undoBulkEdit(t.ctx, edit.batchId);

    expect((await getClassification(t.ctx, id!)).tags).toEqual(tags);
  });

  it('can be undone only once', async () => {
    const [id] = await seed([row('A')]);
    const edit = await bulkEditClassification(t.ctx, {
      transactionIds: [id!],
      changes: { payeeName: 'Shop' },
    });
    await undoBulkEdit(t.ctx, edit.batchId);

    await expect(undoBulkEdit(t.ctx, edit.batchId)).rejects.toThrow(
      'This Bulk edit can no longer be undone',
    );
  });

  it('refuses, changing nothing, when a Transaction changed since', async () => {
    const [first, second] = await seed([row('A'), row('B')]);
    const edit = await bulkEditClassification(t.ctx, {
      transactionIds: [first!, second!],
      changes: { payeeName: 'Shop' },
    });
    await editClassification(t.ctx, second!, { notes: 'later' });

    await expect(undoBulkEdit(t.ctx, edit.batchId)).rejects.toMatchObject({
      code: 'validation',
      message: expect.stringMatching(/changed since/),
    });
    expect(await getClassification(t.ctx, first!)).toMatchObject({ payee: { name: 'Shop' } });
  });

  it('refuses when a Tag it would put back has since been deleted', async () => {
    const [id] = await seed([row('A')]);
    await editClassification(t.ctx, id!, { tagNames: ['Gone'] });
    const [tag] = (await getClassification(t.ctx, id!)).tags;
    const edit = await bulkEditClassification(t.ctx, {
      transactionIds: [id!],
      changes: { removeTagIds: [tag!.id] },
    });
    // Off every Transaction now, so the Tag service lets it go.
    await deleteTag(t.ctx, tag!.id);

    await expect(undoBulkEdit(t.ctx, edit.batchId)).rejects.toThrow(/since been deleted/);
    expect((await getClassification(t.ctx, id!)).tags).toEqual([]);
  });

  it('refuses after the undo window', async () => {
    const [id] = await seed([row('A')]);
    const edit = await bulkEditClassification(t.ctx, {
      transactionIds: [id!],
      changes: { payeeName: 'Shop' },
    });
    await t.ctx.db.query(
      `UPDATE bulk_edit_undo SET created_at = now() - make_interval(hours => $1 + 1)`,
      [UNDO_WINDOW_HOURS],
    );

    await expect(undoBulkEdit(t.ctx, edit.batchId)).rejects.toThrow(/no longer be undone/);
  });

  it('refuses an unknown or malformed batch id', async () => {
    await expect(undoBulkEdit(t.ctx, 'not-a-batch')).rejects.toThrow(/no longer be undone/);
    await expect(undoBulkEdit(t.ctx, '00000000-0000-4000-8000-000000000000')).rejects.toThrow(
      /no longer be undone/,
    );
  });

  it('keeps no undo data past the window once the next edit runs', async () => {
    const [id] = await seed([row('A')]);
    await bulkEditClassification(t.ctx, { transactionIds: [id!], changes: { payeeName: 'X' } });
    await t.ctx.db.query(
      `UPDATE bulk_edit_undo SET created_at = now() - make_interval(hours => $1 + 1)`,
      [UNDO_WINDOW_HOURS],
    );

    await bulkEditClassification(t.ctx, { transactionIds: [id!], changes: { payeeName: 'Y' } });

    const left = await t.ctx.db.query('SELECT count(*)::int AS n FROM bulk_edit_undo');
    expect(left.rows[0]).toEqual({ n: 1 });
  });
});

describe('the count a bulk edit was confirmed for', () => {
  it('applies when the scope still holds it', async () => {
    await seed([row('SBB'), row('SBB')]);

    const result = await bulkEditClassification(t.ctx, {
      groupKey: 'sbb',
      expectedCount: 2,
      changes: { payeeName: 'SBB' },
    });

    expect(result.count).toBe(2);
  });

  it('refuses, changing nothing, when the scope grew since', async () => {
    const [first] = await seed([row('SBB'), row('SBB'), row('SBB')]);

    await expect(
      bulkEditClassification(t.ctx, {
        groupKey: 'sbb',
        expectedCount: 2,
        changes: { payeeName: 'SBB' },
      }),
    ).rejects.toMatchObject({
      code: 'validation',
      message: 'This now applies to 3 Transactions, not 2: check the selection and apply again',
    });
    expect(await getClassification(t.ctx, first!)).toMatchObject({ payee: null });
  });
});
