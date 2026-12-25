import { expect, test, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { createTaxGroup, markCategory } from '../src/server/services/tax';
import { editClassification, splitTransaction } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { defaultTaxYear, yearOf } from '../src/lib/tax/year';
import { textContrastFailures } from './support/contrast';
import { withServices } from './support/services';

/** Breaking a Tax group down and opening the Transactions behind its totals (spec #541). */

const YEAR = defaultTaxYear(swissToday());

/**
 * A Tax group with one marked Category: CHF 300 on one Account, and CHF 60 of a CHF 100
 * Transaction split with an unmarked Category on another.
 */
async function seedTaxGroup(suffix: string) {
  const names = {
    taxGroup: `Health ${suffix}`,
    marked: `Doctor ${suffix}`,
    unmarked: `Food ${suffix}`,
    main: `Main ${suffix}`,
    other: `Other ${suffix}`,
  };
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Tax bank ${suffix}` });
    const group = await createCategoryGroup(ctx, { name: `Costs ${suffix}`, type: 'expense' });
    const marked = await createCategory(ctx, { groupId: group.id, name: names.marked });
    const unmarked = await createCategory(ctx, { groupId: group.id, name: names.unmarked });
    const taxGroup = await createTaxGroup(ctx, { name: names.taxGroup });
    await markCategory(ctx, marked.id, { taxGroupId: taxGroup.id });

    const pay = async (name: string, amountMinor: number, description: string) => {
      const account = await createAccount(ctx, {
        bankId: bank.id,
        name,
        kind: 'current',
        currency: 'CHF',
        openingBalanceMinor: 0,
      });
      return createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: `${YEAR}-06-15`,
        amountMinor,
        description,
      });
    };
    const whole = await pay(names.main, -300_00, 'Whole payment');
    await editClassification(ctx, whole.id, { categoryId: marked.id });
    const mixed = await pay(names.other, -100_00, 'Mixed payment');
    await splitTransaction(ctx, mixed.id, [
      { amountMinor: -60_00, categoryId: marked.id },
      { amountMinor: -40_00, categoryId: unmarked.id },
    ]);
  });
  return names;
}

const taxGroupRow = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Tax groups' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });

const drillRows = (page: Page) =>
  page.getByRole('table', { name: 'Transactions and Split lines' }).locator('tbody tr');

test('unfolds a Tax group to an Account, opens its Transactions and comes back', async ({
  page,
}) => {
  const names = await seedTaxGroup(`unfold ${Date.now()}`);
  await page.goto('/tax');
  const row = taxGroupRow(page, names.taxGroup);
  await expect(page.getByText(/net of withholding tax/)).toBeVisible();

  // By keyboard: the folds are native
  await row.getByText('1 Category', { exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(row.getByText(names.marked, { exact: true })).toBeVisible();
  await row.getByText('2 Accounts', { exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(row.getByRole('link', { name: new RegExp(names.main) })).toContainText('300');
  expect((await textContrastFailures(page)).failures).toEqual([]);

  await row.getByRole('link', { name: new RegExp(names.other) }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: `${names.marked} · ${names.other}` }),
  ).toBeVisible();
  // Only the Split line it counts, not the whole CHF 100
  await expect(drillRows(page)).toHaveCount(1);
  await expect(drillRows(page)).toContainText(`Split line: ${names.marked}`);
  await expect(drillRows(page)).toContainText('60.00');
  await expect(page.getByRole('status')).toContainText('60.00');
  expect((await textContrastFailures(page)).failures).toEqual([]);

  await page.getByRole('link', { name: 'Back to Tax file' }).click();
  await expect(page).toHaveURL(new RegExp(`/tax\\?year=${YEAR}$`));
  await expect(taxGroupRow(page, names.taxGroup)).toBeVisible();
});

test("opens a whole Tax group's total and one of its Transactions", async ({ page }) => {
  const names = await seedTaxGroup(`whole ${Date.now()}`);
  await page.goto('/tax');

  await taxGroupRow(page, names.taxGroup)
    .getByRole('link', { name: `Total of ${names.taxGroup}` })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: names.taxGroup })).toBeVisible();
  await expect(drillRows(page)).toHaveCount(2);
  await expect(page.getByRole('status')).toContainText('360.00');

  await drillRows(page).filter({ hasText: names.main }).getByRole('link').click();
  await expect(page).toHaveURL(/\/transactions\//);
});

test('lists the Categories with no Tax group, collapsed', async ({ page }) => {
  const names = await seedTaxGroup(`loose ${Date.now()}`);
  await page.goto('/tax');
  const loose = page.getByRole('region', { name: 'Categories with no Tax group' });
  const total = loose.getByRole('link', { name: `Total of ${names.unmarked}` });

  await expect(total).toBeHidden();
  await loose.locator('summary').first().click();
  await expect(total).toContainText('40');
  await expect(loose.getByText(names.marked)).toHaveCount(0);

  await total.click();
  await expect(drillRows(page)).toHaveCount(1);
  await expect(drillRows(page)).toContainText(`Split line: ${names.unmarked}`);
});

test('refuses a total that does not exist', async ({ page }) => {
  for (const query of [
    '',
    '?year=2020&section=tax-group&id=nope',
    `?year=${yearOf(swissToday()) + 1}&section=tax-group&id=nope`,
  ]) {
    const response = await page.goto(`/tax/drill${query}`);
    expect(response!.status()).toBe(404);
  }
});

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('unfolds and opens a total without a sideways scroll', async ({ page }) => {
    const names = await seedTaxGroup(`touch ${Date.now()}`);
    await page.goto('/tax');
    const row = taxGroupRow(page, names.taxGroup);
    const hasSidewaysScroll = () =>
      page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

    for (const fold of ['1 Category', '2 Accounts']) {
      const summary = row.getByText(fold, { exact: true });
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await summary.tap();
    }
    const account = row.getByRole('link', { name: new RegExp(names.main) });
    expect((await account.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await hasSidewaysScroll()).toBe(false);

    await account.tap();
    await expect(drillRows(page)).toHaveCount(1);
    expect(await hasSidewaysScroll()).toBe(false);
  });
});
