import { expect, test } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { addTranche, createMortgage } from '../src/server/services/mortgages';
import { createRealEstate } from '../src/server/services/real-estate';
import { createTaxGroup, markCategory } from '../src/server/services/tax';
import { splitTransaction } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { defaultTaxYear } from '../src/lib/tax/year';
import { textContrastFailures } from './support/contrast';
import { withServices } from './support/services';

/** The Tax file's Mortgage interest (spec #541), listed per Mortgage and in no Tax group. */

const YEAR = defaultTaxYear(swissToday());

/**
 * A payment of CHF 1,000 split under one Category marked with a Tax group: CHF 700 of Mortgage
 * interest, and CHF 300 naming no Tranche.
 */
async function seedInterest(suffix: string) {
  const names = {
    mortgage: `Home ${suffix}`,
    taxGroup: `Debts ${suffix}`,
    category: `Loan costs ${suffix}`,
  };
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Interest bank ${suffix}` });
    const shared = { bankId: bank.id, currency: 'CHF', openingDate: `${YEAR}-01-01` };
    const main = await createAccount(ctx, {
      ...shared,
      name: `Main ${suffix}`,
      kind: 'current',
      openingBalanceMinor: 5_000_00,
    });
    const loan = await createAccount(ctx, {
      ...shared,
      name: `Loan ${suffix}`,
      kind: 'loan',
      openingBalanceMinor: -400_000_00,
    });
    const realEstate = await createRealEstate(ctx, { name: `House ${suffix}` });
    const mortgage = await createMortgage(ctx, {
      name: names.mortgage,
      realEstateId: realEstate.id,
    });
    const tranche = await addTranche(ctx, mortgage.id, {
      accountId: loan.id,
      rateType: 'fixed',
      rateBasisPoints: 125,
      startDate: `${YEAR}-01-01`,
      maturityDate: `${YEAR + 10}-01-01`,
      amountBorrowedMinor: 400_000_00,
    });
    const group = await createCategoryGroup(ctx, { name: `Housing ${suffix}`, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: names.category });
    const taxGroup = await createTaxGroup(ctx, { name: names.taxGroup });
    await markCategory(ctx, category.id, { taxGroupId: taxGroup.id });
    const payment = await createManualTransaction(ctx, {
      accountId: main.id,
      bookingDate: `${YEAR}-06-30`,
      amountMinor: -1_000_00,
      description: `Payment ${suffix}`,
    });
    await splitTransaction(ctx, payment.id, [
      { amountMinor: -700_00, categoryId: category.id, trancheId: tranche.id },
      { amountMinor: -300_00, categoryId: category.id },
    ]);
  });
  return names;
}

test('lists Mortgage interest apart from the Tax group it is marked with, and opens it', async ({
  page,
}) => {
  const names = await seedInterest(String(Date.now()));

  await page.goto('/tax');

  const taxGroup = page
    .getByRole('region', { name: 'Tax groups' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: names.taxGroup, exact: true }) });
  await expect(taxGroup.getByRole('link', { name: `Total of ${names.taxGroup}` })).toContainText(
    '300',
  );
  await expect(taxGroup).toContainText(/Leaves out CHF .?700 of Mortgage interest/);

  const total = page
    .getByRole('region', { name: 'Mortgage interest' })
    .getByRole('link', { name: `Total of ${names.mortgage}` });
  await expect(total).toContainText('700');
  expect((await textContrastFailures(page)).failures).toEqual([]);

  await total.click();
  await expect(
    page.getByRole('heading', { level: 1, name: `Mortgage interest, ${names.mortgage}` }),
  ).toBeVisible();
  const rows = page
    .getByRole('table', { name: 'Transactions and Split lines' })
    .locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(`Split line: ${names.category}`);
  await expect(rows).toContainText('700.00');
});
