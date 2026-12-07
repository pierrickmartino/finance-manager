import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedTransactions, type SeedTransaction } from '@test/support/transactions';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { editClassification } from './classification';
import { splitTransaction } from './split';
import { suggestClassification } from './suggest';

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

async function category(name: string) {
  const group = await createCategoryGroup(t.ctx, { name: `${name} group`, type: 'expense' });
  return createCategory(t.ctx, { groupId: group.id, name });
}

const coop = (bookingDate: string): SeedTransaction => ({
  bookingDate,
  amountMinor: -4590,
  rawDescription: 'COOP EXEMPLE CAROUGE',
});

describe('suggestClassification', () => {
  it('suggests the Payee and Category most often given to the same description', async () => {
    const groceries = await category('Groceries');
    const household = await category('Household');
    const [a, b, c, open] = await seed([
      coop('2025-10-01'),
      coop('2025-10-08'),
      coop('2025-10-15'),
      coop('2025-10-22'),
    ]);
    await editClassification(t.ctx, a!, { payeeName: 'Coop', categoryId: groceries.id });
    await editClassification(t.ctx, b!, { payeeName: 'Coop', categoryId: groceries.id });
    await editClassification(t.ctx, c!, { payeeName: 'Coop Pronto', categoryId: household.id });

    expect(await suggestClassification(t.ctx, open!)).toEqual({
      payeeName: 'Coop',
      category: { id: groceries.id, name: 'Groceries' },
    });
  });

  it('matches by the counterparty name too, where the description changes each time', async () => {
    const [classified, open] = await seed([
      {
        bookingDate: '2025-10-01',
        amountMinor: -2280,
        rawDescription: 'CARTE X1234 01/10 PHARMACIE',
        counterpartyName: 'Pharmacie du Lac',
      },
      {
        bookingDate: '2025-11-02',
        amountMinor: -1850,
        rawDescription: 'CARTE X1234 02/11 PHARMACIE',
        counterpartyName: 'Pharmacie du Lac',
      },
    ]);
    await editClassification(t.ctx, classified!, { payeeName: 'Pharmacie du Lac' });

    expect(await suggestClassification(t.ctx, open!)).toEqual({
      payeeName: 'Pharmacie du Lac',
      category: null,
    });
  });

  it('learns nothing from a split Transaction, nor from the Transaction itself', async () => {
    const groceries = await category('Groceries');
    const [split, open] = await seed([coop('2025-10-01'), coop('2025-10-08')]);
    await splitTransaction(t.ctx, split!, [
      { amountMinor: -4000, categoryId: groceries.id },
      { amountMinor: -590, categoryId: groceries.id },
    ]);
    await editClassification(t.ctx, open!, { payeeName: 'Coop' });

    expect(await suggestClassification(t.ctx, open!)).toEqual({ payeeName: null, category: null });
  });
});
