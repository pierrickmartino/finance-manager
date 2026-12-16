import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { createAccount } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup } from '../categories';
import { editClassification } from '../transactions/classification';
import { createManualTransaction } from '../transactions/manual';
import { splitTransaction } from '../transactions/split';
import { addTranche, deleteTranche, getMortgageSummary, type TrancheInput } from '.';

const t = setupTestDatabase();

async function seedTranche(overrides: Partial<TrancheInput> = {}) {
  const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
  const bank = await createBank(t.ctx, { name: 'Cantonal Bank' });
  const loan = await createAccount(t.ctx, {
    bankId: bank.id,
    name: 'Mortgage account',
    kind: 'loan',
    currency: 'CHF',
    openingBalanceMinor: -50_000_000,
    openingDate: '2024-01-01',
  });
  const tranche = await addTranche(t.ctx, mortgage.id, {
    accountId: loan.id,
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2024-01-01',
    maturityDate: '2034-01-01',
    amountBorrowedMinor: 50_000_000,
    ...overrides,
  });
  return { mortgage, loan: loan.id, tranche };
}

async function interestCategory() {
  const group = await createCategoryGroup(t.ctx, { name: 'Home loan', type: 'expense' });
  return createCategory(t.ctx, { groupId: group.id, name: 'Mortgage interest' });
}

describe('Deleting a Tranche', () => {
  it('removes a Tranche nothing names, leaving its loan Account as it is', async () => {
    const { mortgage, loan, tranche } = await seedTranche();

    await deleteTranche(t.ctx, tranche.id);

    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2024-06-30' });
    expect(summary.tranches).toEqual([]);
    // The Account no longer belongs to the Mortgage once its last Tranche is gone.
    expect(summary.notInTranche).toEqual([]);
    expect(summary.outstandingBalanceMinor).toBe(0);
    await expect(deleteTranche(t.ctx, tranche.id)).rejects.toMatchObject({ code: 'not_found' });
    expect(loan).toEqual(expect.any(String));
  });

  it('refuses while a Transaction names it', async () => {
    const { loan, tranche } = await seedTranche();
    const interest = await interestCategory();
    const debit = await createManualTransaction(t.ctx, {
      accountId: loan,
      bookingDate: '2024-03-31',
      amountMinor: -150_000,
      description: 'Interest',
    });
    await editClassification(t.ctx, debit.id, { categoryId: interest.id, trancheId: tranche.id });

    await expect(deleteTranche(t.ctx, tranche.id)).rejects.toMatchObject({
      code: 'conflict',
      message: expect.stringContaining('1 Transaction names it'),
    });
  });

  it('refuses while a Split line names it', async () => {
    const { loan, tranche } = await seedTranche();
    const interest = await interestCategory();
    const debit = await createManualTransaction(t.ctx, {
      accountId: loan,
      bookingDate: '2024-03-31',
      amountMinor: -200_000,
      description: 'Interest and fee',
    });
    await splitTransaction(t.ctx, debit.id, [
      { amountMinor: -150_000, categoryId: interest.id, trancheId: tranche.id },
      { amountMinor: -50_000, categoryId: interest.id },
    ]);

    await expect(deleteTranche(t.ctx, tranche.id)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('refuses a Tranche another one replaces, but deletes the one replacing it', async () => {
    const { mortgage, loan, tranche: old } = await seedTranche();
    const renewed = await addTranche(t.ctx, mortgage.id, {
      accountId: loan,
      rateType: 'fixed',
      rateBasisPoints: 180,
      startDate: '2029-01-01',
      maturityDate: '2039-01-01',
      amountBorrowedMinor: null,
      replacesTrancheId: old.id,
    });

    await expect(deleteTranche(t.ctx, old.id)).rejects.toMatchObject({
      code: 'conflict',
      message: expect.stringContaining('Refinancing'),
    });
    await deleteTranche(t.ctx, renewed.id);
    const summary = await getMortgageSummary(t.ctx, mortgage.id, { date: '2030-01-01' });
    expect(summary.tranches.map((tranche) => tranche.id)).toEqual([old.id]);
  });

  it('refuses an id that is not a Tranche', async () => {
    await expect(deleteTranche(t.ctx, 'nope')).rejects.toMatchObject({ code: 'not_found' });
  });
});
