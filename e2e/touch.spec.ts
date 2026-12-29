import { expect, test, type Locator } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { recordBalanceSnapshot } from '../src/server/services/balance-snapshots';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { addTranche, createMortgage, pledgeAccount } from '../src/server/services/mortgages';
import { createPayee } from '../src/server/services/payees';
import { createRealEstate, recordValuation } from '../src/server/services/real-estate';
import { createRule } from '../src/server/services/rules';
import { createTag } from '../src/server/services/tags';
import { editClassification } from '../src/server/services/transactions/classification';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { addDays, swissToday } from '../src/lib/dates';
import { withServices } from './support/services';
import { smallTargets, touchTargets } from './support/touch';
import { openMoreFilters, seedUbsAccount } from './support/transactions';

/** Every page on a phone (ADR-0034): each control offers at least 44px, 24px in a table's row. */

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

/** One of each item, for the pages that show one. */
async function seedItems(suffix: number) {
  return withServices(async (ctx) => {
    const name = `Touched ${suffix}`;
    const bank = await createBank(ctx, { name });
    const loan = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'loan',
      importFormat: null,
      name,
      currency: 'CHF',
      openingBalanceMinor: -400_000_00,
      openingDate: '2024-01-01',
    });
    // A name with no place to break, on an Account whose Balance snapshot differs: a notice names it.
    const long = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `${suffix}${'x'.repeat(80)}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2024-01-01',
    });
    await createManualTransaction(ctx, {
      accountId: long.id,
      bookingDate: '2024-06-01',
      amountMinor: -50_00,
      description: 'y'.repeat(80),
    });
    await recordBalanceSnapshot(ctx, {
      accountId: long.id,
      date: '2025-01-01',
      balanceMinor: 100_00,
    });
    const realEstate = await createRealEstate(ctx, { name });
    await recordValuation(ctx, realEstate.id, { date: '2025-01-01', amountMinor: 900_000_00 });
    const mortgage = await createMortgage(ctx, { name, realEstateId: realEstate.id });
    const tranche = await addTranche(ctx, mortgage.id, {
      accountId: loan.id,
      rateType: 'fixed',
      rateBasisPoints: 110,
      startDate: '2024-01-01',
      maturityDate: '2031-01-01',
      amountBorrowedMinor: 400_000_00,
    });
    // One 3a pledged and one left to pledge, both with long names: the Mortgage's page lists them.
    const pillar = (accountName: string) =>
      createAccount(ctx, {
        bankId: bank.id,
        kind: '3a',
        importFormat: null,
        name: accountName,
        currency: 'CHF',
        openingBalanceMinor: 20_000_00,
        openingDate: '2024-01-01',
      });
    const pledged = await pillar(`${suffix}${'p'.repeat(80)}`);
    await pledgeAccount(ctx, mortgage.id, { accountId: pledged.id });
    await pillar(`Pillar 3a left to pledge, with a name longer than a phone is wide ${suffix}`);
    const group = await createCategoryGroup(ctx, { name, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name });
    const payee = await createPayee(ctx, name);
    const tag = await createTag(ctx, name);
    // A charge a month, for Recurring payments to recognise.
    for (const daysAgo of [100, 70, 40, 10]) {
      const charge = await createManualTransaction(ctx, {
        accountId: loan.id,
        bookingDate: addDays(swissToday(), -daysAgo),
        amountMinor: -20_00,
        description: name,
      });
      await editClassification(ctx, charge.id, { payeeId: payee.id, categoryId: category.id });
    }
    const rule = await createRule(ctx, {
      name,
      conditions: [{ type: 'text', field: 'description', operator: 'contains', value: name }],
      actions: { payeeId: null, categoryId: category.id, tagIds: [] },
    });
    return { bank, long, realEstate, mortgage, tranche, group, payee, tag, rule };
  });
}

test('every page offers controls large enough to touch, and none scrolls sideways', async ({
  page,
}) => {
  test.slow();
  const seeded = await seedItems(Date.now());
  const { id: accountId } = await seedUbsAccount('Touch');
  for (const path of [
    '/accounts',
    `/accounts/${accountId}`,
    `/accounts/${accountId}?tab=manage`,
    `/accounts/${accountId}?edit=account`,
    `/accounts/${seeded.long.id}`,
    '/accounts/pension',
    `/banks?bank=${seeded.bank.id}`,
    '/mortgages',
    `/mortgages/${seeded.mortgage.id}`,
    `/mortgages/${seeded.mortgage.id}?edit=tranche&item=${seeded.tranche.id}`,
    `/mortgages/real-estate/${seeded.realEstate.id}`,
    '/tax',
    '/transactions',
    '/unclassified',
    `/categories?group=${seeded.group.id}`,
    `/payees?payee=${seeded.payee.id}`,
    `/tags?tag=${seeded.tag.id}`,
    `/rules?rule=${seeded.rule.id}`,
    '/rules?add=rule',
    '/rules/apply',
    '/recurring-payments',
    '/history',
    '/settings',
  ]) {
    await page.goto(path);
    if (/[?&](edit|add)=/.test(path)) await expect(page.getByRole('dialog')).toBeVisible();
    // The page itself, not the skeleton standing in for it, which has nothing to touch.
    await expect(page.getByTestId('page-header-loading')).toHaveCount(0);
    await expect(page.getByTestId('page-header')).toBeAttached();
    await expect.poll(async () => (await touchTargets(page)).length).toBeGreaterThan(0);
    // Polled: the Rules flow, placed in pixels, grows its rows once it runs in the browser.
    await expect.poll(() => smallTargets(page), { message: path }).toEqual([]);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect.soft(width, `${path}: its width`).toBeLessThanOrEqual(390);
  }
});

test('a menu of filters and a list of choices are large enough to touch', async ({ page }) => {
  await seedUbsAccount('Touch filters');
  await page.goto('/transactions');
  await openMoreFilters(page);
  expect(await smallTargets(page)).toEqual([]);

  await page.goto('/history');
  await page.getByLabel('Made by').tap();
  const option = (await page.getByRole('option', { name: 'Manual edit' }).boundingBox())!;
  expect(Math.round(option.height)).toBeGreaterThanOrEqual(44);
});

test('buttons and fields stay as tall as the Period selector', async ({ page }) => {
  const { id } = await seedUbsAccount('Touch size');
  const heightOf = async (control: Locator) => (await control.boundingBox())!.height;

  await page.goto(`/accounts/${id}`);
  const header = page.getByTestId('page-header');
  const period = await heightOf(header.getByRole('form', { name: 'Period' }));
  expect(period).toBe(32);
  expect(await heightOf(header.getByRole('link', { name: /^Edit/ }))).toBe(period);
  expect(await heightOf(header.getByRole('button', { name: 'Add' }))).toBe(period);

  await page.goto('/transactions');
  const main = page.getByRole('main');
  for (const control of [
    main.getByRole('textbox', { name: 'Search' }),
    main.getByRole('button', { name: 'Search', exact: true }),
    main.locator('summary', { hasText: 'More filters' }),
    main.getByRole('link', { name: 'Export CSV' }),
  ]) {
    expect(await heightOf(control)).toBe(period);
  }
});
