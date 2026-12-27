import { touchHeight } from './support/touch';
import { openEditDrawer } from './support/edit-drawer';
import { expect, test, type Page } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { createTaxGroup } from '../src/server/services/tax';
import { editClassification } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { defaultTaxYear } from '../src/lib/tax/year';
import { chooseOption } from './support/accounts';
import { addDrawer } from './support/add-drawer';
import { openPage } from './support/app-bar';
import { textContrastFailures } from './support/contrast';
import { withServices } from './support/services';

/** The Tax file (spec #541): Tax groups, marking Categories, and each group's net total. */

const YEAR = defaultTaxYear(swissToday());

/** An Expense Category with a cost of CHF 1,200 and a refund of CHF 200 in the Tax year. */
async function seedCosts(suffix: string): Promise<{ category: string; group: string }> {
  const names = { category: `Doctor ${suffix}`, group: `Health ${suffix}` };
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Tax bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name: `Tax account ${suffix}`,
      kind: 'current',
      currency: 'CHF',
      openingBalanceMinor: 0,
    });
    const group = await createCategoryGroup(ctx, { name: names.group, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: names.category });
    for (const [day, amountMinor] of [
      ['01-01', -1_200_00],
      ['12-31', 200_00],
    ] as const) {
      const { id } = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: `${YEAR}-${day}`,
        amountMinor,
        description: 'Doctor',
      });
      await editClassification(ctx, id, { categoryId: category.id });
    }
  });
  return names;
}

const taxGroupRow = (page: Page, name: string) =>
  page
    .getByRole('region', { name: 'Tax groups' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name, exact: true }) });

const markField = (page: Page, { group, category }: { group: string; category: string }) =>
  page.getByRole('combobox', { name: `Tax group of ${group} › ${category}` });

test('creates a Tax group, marks a Category and sees its total, then renames and deletes it', async ({
  page,
}) => {
  const suffix = `flow ${Date.now()}`;
  const costs = await seedCosts(suffix);
  const name = `Health costs ${suffix}`;
  const renamed = `Medical costs ${suffix}`;

  await page.goto('/accounts');
  await openPage(page, 'Tax file');
  await expect(page.getByRole('heading', { name: 'Tax file', level: 1 })).toBeVisible();
  await expect(page.getByTestId('page-header')).toContainText(`Tax year ${YEAR}`);

  await page.getByRole('link', { name: 'Add Tax group' }).click();
  const drawer = addDrawer(page, 'Tax group');
  await drawer.getByLabel('Tax group name').fill(name);
  await drawer.getByRole('button', { name: 'Add Tax group' }).click();
  await expect(drawer).toBeHidden();
  const row = taxGroupRow(page, name);
  await expect(row).toContainText('CHF 0');

  await chooseOption(markField(page, costs), name);
  // 1,200 paid less 200 refunded
  await expect(row.getByTitle(/1.000\.00/).first()).toBeVisible();
  await page.reload();
  await expect(markField(page, costs)).toHaveText(name);
  expect((await textContrastFailures(page)).failures).toEqual([]);

  const edit = await openEditDrawer(page, row, 'Tax group', `Edit ${name}`);
  await edit.getByLabel('Tax group name').fill(renamed);
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  const renamedRow = taxGroupRow(page, renamed);
  await expect(renamedRow).toBeVisible();

  page.once('dialog', (dialog) => dialog.accept());
  await openEditDrawer(page, renamedRow, 'Tax group', `Edit ${renamed}`);
  await edit.getByRole('button', { name: 'Delete Tax group' }).click();
  await expect(renamedRow).toHaveCount(0);
  await expect(edit).toBeHidden();
  await expect(page).not.toHaveURL(/edit=/);
});

test('marks a Category with the keyboard alone', async ({ page }) => {
  const suffix = `keys ${Date.now()}`;
  const costs = await seedCosts(suffix);
  // Another Tax group keeps the list on the page whatever other specs delete
  await withServices((ctx) => createTaxGroup(ctx, { name: `Keyboard ${suffix}` }));

  await page.goto('/tax');
  const field = markField(page, costs);
  await field.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.type(`Keyboard ${suffix}`);
  await page.keyboard.press('Enter');

  await expect(field).toHaveText(`Keyboard ${suffix}`);
  await expect(field).toBeFocused();
  await expect(
    taxGroupRow(page, `Keyboard ${suffix}`)
      .getByTitle(/1.000\.00/)
      .first(),
  ).toBeVisible();
});

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('marks a Category through a target at least 44px tall', async ({ page }) => {
    const suffix = `touch ${Date.now()}`;
    const costs = await seedCosts(suffix);
    await withServices((ctx) => createTaxGroup(ctx, { name: `Touch ${suffix}` }));

    await page.goto('/tax');
    const field = markField(page, costs);
    await field.scrollIntoViewIfNeeded();
    expect(await touchHeight(field)).toBeGreaterThanOrEqual(44);
    await field.tap();
    await page.getByRole('option', { name: `Touch ${suffix}` }).tap();

    await expect(field).toHaveText(`Touch ${suffix}`);
    await expect(
      taxGroupRow(page, `Touch ${suffix}`)
        .getByTitle(/1.000\.00/)
        .first(),
    ).toBeVisible();
  });
});
