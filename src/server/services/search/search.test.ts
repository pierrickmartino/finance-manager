import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions } from '@test/support/transactions';
import { archiveAccount, createAccount, type Account } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { ValidationError } from '../errors';
import { editClassification } from '../transactions/classification';
import { listSearchItems, previewItem, searchTransactions } from '.';

const t = setupTestDatabase();

async function addAccount(name: string): Promise<Account> {
  const bank = await createBank(t.ctx, { name: `Bank of ${name}` });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name,
    currency: 'CHF',
    kind: 'current',
    importFormat: null,
    openingBalanceMinor: 0,
    openingDate: '2025-01-01',
  });
}

describe('listSearchItems', () => {
  it('names items with what tells them apart and what holds them', async () => {
    const account = await addAccount('Household');
    const group = await createCategoryGroup(t.ctx, { name: 'Sweet things', type: 'expense' });
    const category = await createCategory(t.ctx, { groupId: group.id, name: 'Cakes' });

    const items = await listSearchItems(t.ctx);

    expect(items).toContainEqual({
      kind: 'account',
      id: account.id,
      name: 'Household',
      detail: 'Bank of Household · CHF',
      parentId: account.bankId,
      isArchived: false,
    });
    expect(items).toContainEqual(
      expect.objectContaining({
        kind: 'category',
        id: category.id,
        detail: 'Sweet things',
        parentId: group.id,
      }),
    );
    expect(items).toContainEqual(expect.objectContaining({ kind: 'group', id: group.id }));
    expect(items).toContainEqual(expect.objectContaining({ kind: 'bank', id: account.bankId }));
  });

  it('puts an archived Account last', async () => {
    const archived = await addAccount('Aardvark');
    await addAccount('Zebra');
    await archiveAccount(t.ctx, archived.id);

    const items = await listSearchItems(t.ctx);

    expect(items.at(-1)).toMatchObject({ id: archived.id, isArchived: true });
  });
});

describe('searchTransactions', () => {
  it('finds bank text, newest first, and counts the ones it leaves out', async () => {
    const account = await addAccount('Household');
    await seedTransactions(
      t.ctx.db,
      account,
      Array.from({ length: 9 }, (_, day) => ({
        bookingDate: `2025-10-0${day + 1}`,
        amountMinor: -500,
        rawDescription: 'KIOSK GARE',
      })),
    );

    const found = await searchTransactions(t.ctx, { text: 'kiosk', size: null });

    expect(found.total).toBe(9);
    expect(found.hits).toHaveLength(7);
    expect(found.hits[0]).toMatchObject({
      name: 'KIOSK GARE',
      detail: 'Unclassified · Household',
      bookingDate: '2025-10-09',
      amountMinor: -500,
    });
  });

  it('finds an amount whichever way the money went', async () => {
    const account = await addAccount('Household');
    await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-10-01', amountMinor: -12738 },
      { bookingDate: '2025-10-02', amountMinor: 12738 },
      { bookingDate: '2025-10-03', amountMinor: -12800 },
    ]);

    const found = await searchTransactions(t.ctx, {
      text: '127.38',
      size: { min: 12738, max: 12738 },
    });

    expect(found.matched).toBe('amount');
    expect(found.hits.map((hit) => hit.amountMinor)).toEqual([12738, -12738]);
  });

  it('falls back to the bank text when no Transaction has the amount', async () => {
    const account = await addAccount('Household');
    await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-10-01', amountMinor: -100, rawDescription: 'INVOICE 4711' },
    ]);

    const found = await searchTransactions(t.ctx, {
      text: '4711',
      size: { min: 471100, max: 471199 },
    });

    expect(found).toMatchObject({ matched: 'text', total: 1 });
  });
});

describe('previewItem', () => {
  it("reads a Payee's Transactions only", async () => {
    const account = await addAccount('Household');
    const [id] = await seedTransactions(t.ctx.db, account, [
      { bookingDate: '2025-10-01', amountMinor: -100 },
      { bookingDate: '2025-10-02', amountMinor: -200 },
    ]);
    await editClassification(t.ctx, id!, { payeeName: 'Corner shop' });
    const payee = (await listSearchItems(t.ctx)).find((item) => item.kind === 'payee')!;

    const preview = await previewItem(t.ctx, { kind: 'payee', id: payee.id });

    expect(preview.total).toBe(1);
    expect(preview.hits[0]).toMatchObject({ id, name: 'Corner shop' });
  });

  it('refuses a kind with no Transactions of its own, and an id that is not one', async () => {
    const id = crypto.randomUUID();
    await expect(previewItem(t.ctx, { kind: 'bank', id })).rejects.toThrow(ValidationError);
    await expect(previewItem(t.ctx, { kind: 'payee', id: 'x' })).rejects.toThrow(ValidationError);
  });
});
