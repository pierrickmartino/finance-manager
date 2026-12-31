import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { createSecuredMortgage } from '@test/support/mortgages';
import { createAccount, type AccountKind } from '../accounts';
import { createBank } from '../banks';
import { listHistory } from '../history';
import { listRealEstate } from '../real-estate';
import {
  addTranche,
  deleteMortgage,
  deleteTranche,
  listMortgages,
  pledgeAccount,
  unpledgeAccount,
} from '.';

const t = setupTestDatabase();

async function seedAccount(name: string, kind: AccountKind): Promise<string> {
  const bank = await createBank(t.ctx, { name: `Bank of ${name}` });
  const account = await createAccount(t.ctx, {
    bankId: bank.id,
    name,
    kind,
    currency: 'CHF',
    openingBalanceMinor: kind === 'loan' ? -50_000_000 : 1_000_000,
    openingDate: '2024-01-01',
  });
  return account.id;
}

async function seedTranche(mortgageId: string) {
  return addTranche(t.ctx, mortgageId, {
    accountId: await seedAccount('Loan', 'loan'),
    rateType: 'fixed',
    rateBasisPoints: 125,
    startDate: '2024-01-01',
    maturityDate: '2034-01-01',
    amountBorrowedMinor: 50_000_000,
  });
}

describe('Deleting a Mortgage', () => {
  it('removes an empty Mortgage, leaving its Real Estate and the other Mortgages', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const other = await createSecuredMortgage(t.ctx, { name: 'Chalet' });
    const realEstate = await listRealEstate(t.ctx, { date: '2025-01-01' });

    await deleteMortgage(t.ctx, mortgage.id);

    expect(await listMortgages(t.ctx)).toEqual([other]);
    expect(await listRealEstate(t.ctx, { date: '2025-01-01' })).toEqual(realEstate);
  });

  it('records what it held in History', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });

    await deleteMortgage(t.ctx, mortgage.id);

    const entries = await listHistory(t.ctx, { entityType: 'mortgage', entityId: mortgage.id });
    expect(entries).toContainEqual(
      expect.objectContaining({ field: 'name', before: 'Home', after: null }),
    );
  });

  it('refuses while it has a Tranche, until that one is deleted', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const tranche = await seedTranche(mortgage.id);

    await expect(deleteMortgage(t.ctx, mortgage.id)).rejects.toMatchObject({
      code: 'conflict',
      message: '"Home" still has 1 Tranche: delete each Tranche and unpledge each 3a Account first',
    });

    await deleteTranche(t.ctx, tranche.id);
    await deleteMortgage(t.ctx, mortgage.id);
    expect(await listMortgages(t.ctx)).toEqual([]);
  });

  it('refuses while a 3a Account is pledged to it, until unpledged', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    const accountId = await seedAccount('Pillar', '3a');
    await pledgeAccount(t.ctx, mortgage.id, { accountId });

    await expect(deleteMortgage(t.ctx, mortgage.id)).rejects.toMatchObject({
      code: 'conflict',
      message:
        '"Home" still has 1 pledged 3a Account: delete each Tranche and unpledge each 3a Account first',
    });

    await unpledgeAccount(t.ctx, accountId);
    await deleteMortgage(t.ctx, mortgage.id);
    expect(await listMortgages(t.ctx)).toEqual([]);
  });

  it('names both when it has Tranches and pledged Accounts', async () => {
    const mortgage = await createSecuredMortgage(t.ctx, { name: 'Home' });
    await seedTranche(mortgage.id);
    await pledgeAccount(t.ctx, mortgage.id, { accountId: await seedAccount('Pillar', '3a') });

    await expect(deleteMortgage(t.ctx, mortgage.id)).rejects.toMatchObject({
      message: expect.stringContaining('1 Tranche and 1 pledged 3a Account'),
    });
  });

  it('refuses a Mortgage that does not exist', async () => {
    await expect(deleteMortgage(t.ctx, 'nope')).rejects.toMatchObject({ code: 'not_found' });
  });
});
