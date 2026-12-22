import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions } from '@test/support/transactions';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { createRule } from '../rules';
import { previewApplyRules } from '../rules/existing';
import { createTag, listTags } from '../tags';
import { editClassification } from './classification';
import { splitTransaction } from './split';
import { listTransactions } from '.';

/** The Transaction list's Tag filter with Tags on Split lines. */

const t = setupTestDatabase();

/** Two CHF 400 Transactions and the Tag "Renovation", carried by neither yet. */
async function seedRenovation() {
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
  const [older, newer] = await seedTransactions(t.ctx.db, account, [
    { bookingDate: '2025-10-01', amountMinor: -40000, rawDescription: 'JUMBO' },
    { bookingDate: '2025-10-02', amountMinor: -40000, rawDescription: 'HORNBACH' },
  ]);
  const group = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
  const category = await createCategory(t.ctx, { groupId: group.id, name: 'Works' });
  const tag = await createTag(t.ctx, 'Renovation');
  return { older: older!, newer: newer!, category, tag };
}

async function listedIds(tagId: string): Promise<{ total: number; ids: string[] }> {
  const page = await listTransactions(t.ctx, { tagId });
  return { total: page.total, ids: page.transactions.map((tx) => tx.id) };
}

describe('filter Transactions by Tag with Tags on Split lines', () => {
  it('returns a Transaction when only one of its Split lines carries the Tag', async () => {
    const { newer, category, tag } = await seedRenovation();
    const other = await createTag(t.ctx, 'Garden');
    await splitTransaction(t.ctx, newer, [
      { amountMinor: -30000, categoryId: category.id, tagIds: [tag.id] },
      { amountMinor: -10000, categoryId: category.id, tagIds: [other.id] },
    ]);

    expect(await listedIds(tag.id)).toEqual({ total: 1, ids: [newer] });
  });

  it('returns a Transaction once when both it and one of its Split lines carry the Tag', async () => {
    const { newer, category, tag } = await seedRenovation();
    await editClassification(t.ctx, newer, { tagIds: [tag.id] });
    await splitTransaction(t.ctx, newer, [
      { amountMinor: -30000, categoryId: category.id, tagIds: [tag.id] },
      { amountMinor: -10000, categoryId: category.id },
    ]);

    expect(await listedIds(tag.id)).toEqual({ total: 1, ids: [newer] });
  });

  it('returns a Transaction once when several of its Split lines carry the Tag', async () => {
    const { newer, category, tag } = await seedRenovation();
    await splitTransaction(t.ctx, newer, [
      { amountMinor: -30000, categoryId: category.id, tagIds: [tag.id] },
      { amountMinor: -10000, categoryId: category.id, tagIds: [tag.id] },
    ]);

    expect(await listedIds(tag.id)).toEqual({ total: 1, ids: [newer] });
  });

  it('leaves out a Transaction without the Tag, split or not', async () => {
    const { newer, category, tag } = await seedRenovation();
    const other = await createTag(t.ctx, 'Garden');
    await splitTransaction(t.ctx, newer, [
      { amountMinor: -30000, categoryId: category.id, tagIds: [other.id] },
      { amountMinor: -10000, categoryId: category.id },
    ]);

    expect(await listedIds(tag.id)).toEqual({ total: 0, ids: [] });
  });

  it("lists as many Transactions as the Tag's Transaction count", async () => {
    const { older, newer, category, tag } = await seedRenovation();
    await editClassification(t.ctx, older, { tagIds: [tag.id] });
    await splitTransaction(t.ctx, newer, [
      { amountMinor: -30000, categoryId: category.id, tagIds: [tag.id] },
      { amountMinor: -10000, categoryId: category.id, tagIds: [tag.id] },
    ]);

    expect(await listTags(t.ctx)).toMatchObject([{ name: 'Renovation', transactionCount: 2 }]);
    expect(await listedIds(tag.id)).toEqual({ total: 2, ids: [newer, older] });
  });

  it('selects only Transactions with the Tag itself when applying Rules, not by Split lines', async () => {
    const { older, newer, category, tag } = await seedRenovation();
    await editClassification(t.ctx, older, { tagIds: [tag.id] });
    await splitTransaction(t.ctx, newer, [
      { amountMinor: -30000, categoryId: category.id, tagIds: [tag.id] },
      { amountMinor: -10000, categoryId: category.id },
    ]);
    await createRule(t.ctx, {
      name: 'Everything',
      conditions: [{ type: 'text', field: 'description', operator: 'contains', value: 'O' }],
      actions: { payeeId: null, categoryId: category.id, tagIds: [] },
    });

    const preview = await previewApplyRules(t.ctx, { filter: { tagId: tag.id } });

    expect(preview).toMatchObject({ examined: 1, changedCount: 1 });
    expect(preview.changes.map((change) => change.transactionId)).toEqual([older]);
  });
});
