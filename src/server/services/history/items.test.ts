import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createAccount } from '../accounts';
import { deleteBalanceSnapshot, recordBalanceSnapshot } from '../balance-snapshots';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { createPayee, deletePayee, updatePayee } from '../payees';
import { createRule } from '../rules';
import { createManualTransaction, deleteManualTransaction } from '../transactions/manual';
import { listHistory } from '.';
import { historyItemKey, loadHistoryItems, type HistoryItems, type HistoryItemType } from './items';

const t = setupTestDatabase();

const itemsOfHistory = async (): Promise<HistoryItems> =>
  loadHistoryItems(t.ctx, await listHistory(t.ctx));

const pick = (items: HistoryItems, type: HistoryItemType, id: string) =>
  items[historyItemKey(type, id)];

async function seedAccount() {
  const bank = await createBank(t.ctx, { name: 'UBS' });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    kind: 'current',
    importFormat: null,
    name: 'Yen account',
    currency: 'JPY',
    openingBalanceMinor: 0,
  });
  return { bank, account };
}

describe('the items History names', () => {
  it('names an item and the ones its fields refer to', async () => {
    const { bank, account } = await seedAccount();

    const items = await itemsOfHistory();

    expect(pick(items, 'account', account.id)).toEqual({
      name: 'Yen account',
      date: null,
      currency: 'JPY',
      parentId: null,
      isDeleted: false,
    });
    expect(pick(items, 'bank', bank.id)).toMatchObject({ name: 'UBS' });
  });

  it('names a deleted item as its History last held it', async () => {
    const payee = await createPayee(t.ctx, 'Migro');
    await updatePayee(t.ctx, payee.id, { name: 'Migros' });
    await deletePayee(t.ctx, payee.id);

    expect(pick(await itemsOfHistory(), 'payee', payee.id)).toMatchObject({
      name: 'Migros',
      isDeleted: true,
    });
  });

  it('names a Balance snapshot by its Account and date, once deleted too', async () => {
    const { account } = await seedAccount();
    const snapshot = await recordBalanceSnapshot(t.ctx, {
      accountId: account.id,
      date: '2025-03-31',
      balanceMinor: 900,
    });
    const named = {
      name: 'Yen account',
      date: '2025-03-31',
      currency: 'JPY',
      parentId: account.id,
    };

    expect(pick(await itemsOfHistory(), 'balance_snapshot', snapshot.id)).toEqual({
      ...named,
      isDeleted: false,
    });
    await deleteBalanceSnapshot(t.ctx, snapshot.id);
    expect(pick(await itemsOfHistory(), 'balance_snapshot', snapshot.id)).toEqual({
      ...named,
      isDeleted: true,
    });
  });

  it('names a Transaction as the lists do, once deleted too', async () => {
    const { account } = await seedAccount();
    const { id } = await createManualTransaction(t.ctx, {
      accountId: account.id,
      bookingDate: '2025-01-01',
      amountMinor: -500,
      description: 'Bakery',
    });

    expect(pick(await itemsOfHistory(), 'transaction', id)).toMatchObject({
      name: 'Bakery',
      currency: 'JPY',
      isDeleted: false,
    });
    await deleteManualTransaction(t.ctx, id);
    expect(pick(await itemsOfHistory(), 'transaction', id)).toMatchObject({
      name: 'Bakery',
      currency: 'JPY',
      isDeleted: true,
    });
  });

  it("names what a Rule's conditions and actions refer to", async () => {
    const { account } = await seedAccount();
    const group = await createCategoryGroup(t.ctx, { name: 'Food', type: 'expense' });
    const category = await createCategory(t.ctx, { groupId: group.id, name: 'Groceries' });
    await createRule(t.ctx, {
      name: 'Groceries',
      conditions: [{ type: 'account', accountIds: [account.id] }],
      actions: { payeeId: null, categoryId: category.id, tagIds: [] },
    });
    const entries = (await listHistory(t.ctx)).filter(({ entityType }) => entityType === 'rule');

    const items = await loadHistoryItems(t.ctx, entries);

    expect(pick(items, 'account', account.id)).toMatchObject({ name: 'Yen account' });
    expect(pick(items, 'category', category.id)).toMatchObject({
      name: 'Food › Groceries',
      parentId: group.id,
    });
  });
});
