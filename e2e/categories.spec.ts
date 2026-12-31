import { editDrawer, openEditDrawer } from './support/edit-drawer';
import { chooseOption } from './support/accounts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addDays } from '../src/lib/dates';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { editClassification, splitTransaction } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { ROLLING_MONTHS } from './support/analytics';
import { addCategory, addCategoryGroup, openAddDrawer } from './support/categories';
import { withServices } from './support/services';

function groupListOf(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Category groups' });
}

test('Add offers a Category or a Category group, in the title row; the old create controls are gone', async ({
  page,
}) => {
  await page.goto('/categories');

  const title = (await page.getByRole('heading', { name: 'Categories', level: 1 }).boundingBox())!;
  const add = page.getByRole('button', { name: 'Add', exact: true });
  const button = (await add.boundingBox())!;
  expect(button.x, 'right of the title').toBeGreaterThan(title.x + title.width);
  expect(Math.abs(button.y + button.height / 2 - (title.y + title.height / 2))).toBeLessThan(
    title.height,
  );

  await add.click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveText(['Add Category', 'Add Category group']);
  await page.keyboard.press('Escape');

  await expect(page.getByText('+ New group')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /^New Category in / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add Category' })).toHaveCount(0);
});

test('adds a Category group from the Add drawer, announces it and opens it', async ({ page }) => {
  const name = `Pets ${Date.now().toString(36)}`;
  await page.goto('/categories?period=all-time');

  const drawer = await openAddDrawer(page, 'Category group');
  await expect(page).toHaveURL(/\/categories\?period=all-time&add=category-group$/);
  await drawer.getByLabel('Group name').fill(name);
  await chooseOption(drawer.getByLabel('Type'), 'Income');
  await drawer.getByRole('button', { name: 'Add Category group' }).click();

  await expect(drawer).toBeHidden();
  await expect(
    page.getByRole('status').filter({ hasText: `Category group ${name} added.` }),
  ).toHaveCount(1);
  await expect(page).toHaveURL(/\/categories\?period=all-time&group=[0-9a-f-]+$/);
  await expect(groupListOf(page).getByRole('link', { name })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const pane = page.getByRole('region', { name: `Group ${name}` });
  await expect(pane.getByText('No Categories yet.')).toBeVisible();
  const edit = await openEditDrawer(page, pane, 'Category group', 'Edit group');
  await expect(edit.getByLabel('Type')).toHaveText('Income');
});

test('adds a Category to the group shown, or to another chosen in the drawer', async ({ page }) => {
  const suffix = Date.now().toString(36);
  const garden = `Garden ${suffix}`;
  const car = `Car ${suffix}`;
  const seeds = `Seeds ${suffix}`;
  const fuel = `Fuel ${suffix}`;
  const [gardenId] = await withServices(async (ctx) =>
    Promise.all([
      createCategoryGroup(ctx, { name: garden, type: 'expense' }).then((group) => group.id),
      createCategoryGroup(ctx, { name: car, type: 'expense' }),
    ]),
  );

  // The group the page shows is the one the drawer starts with
  await page.goto(`/categories?group=${gardenId}`);
  let drawer = await openAddDrawer(page, 'Category');
  await expect(drawer.getByLabel('Category group')).toHaveText(garden);
  await drawer.getByLabel('Category name').fill(seeds);
  await drawer.getByRole('button', { name: 'Add Category' }).click();
  await expect(drawer).toBeHidden();
  await expect(
    page.getByRole('status').filter({ hasText: `Category ${seeds} added.` }),
  ).toHaveCount(1);
  const gardenPane = page.getByRole('region', { name: `Group ${garden}` });
  await expect(gardenPane.getByRole('listitem', { name: seeds, exact: true })).toBeVisible();

  // Another group: the page then opens it, with the new Category
  drawer = await openAddDrawer(page, 'Category');
  await chooseOption(drawer.getByLabel('Category group'), car);
  await drawer.getByLabel('Category name').fill(fuel);
  await drawer.getByRole('button', { name: 'Add Category' }).click();
  await expect(drawer).toBeHidden();
  const carPane = page.getByRole('region', { name: `Group ${car}` });
  await expect(carPane.getByRole('listitem', { name: fuel, exact: true })).toBeVisible();
  await expect(groupListOf(page).getByRole('link', { name: car })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('keeps the drawer open with the reason a Category could not be created', async ({ page }) => {
  const suffix = Date.now().toString(36);
  const groupName = `Kids ${suffix}`;
  const toys = `Toys ${suffix}`;
  const groupId = await withServices(async (ctx) => {
    const group = await createCategoryGroup(ctx, { name: groupName, type: 'expense' });
    await createCategory(ctx, { groupId: group.id, name: toys });
    return group.id;
  });

  await page.goto(`/categories?group=${groupId}&add=category`);
  const drawer = page.getByRole('dialog', { name: 'Add Category' });
  await drawer.getByLabel('Category name').fill(toys);
  await drawer.getByRole('button', { name: 'Add Category' }).click();
  await expect(drawer.getByText(`This group already has a Category named "${toys}"`)).toHaveRole(
    'alert',
  );
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel('Category name')).toHaveValue(toys);

  await page.goto(`/categories?add=category-group`);
  const groupDrawer = page.getByRole('dialog', { name: 'Add Category group' });
  await groupDrawer.getByLabel('Group name').fill(groupName);
  await groupDrawer.getByRole('button', { name: 'Add Category group' }).click();
  await expect(
    groupDrawer.getByText(`A Category group named "${groupName}" already exists`),
  ).toHaveRole('alert');
  await expect(groupDrawer).toBeVisible();
});

test('Esc and Cancel close the drawer, keeping the group, focus back on Add', async ({ page }) => {
  const groupName = `Gifts ${Date.now().toString(36)}`;
  const groupId = await withServices(
    async (ctx) => (await createCategoryGroup(ctx, { name: groupName, type: 'expense' })).id,
  );
  await page.goto(`/categories?group=${groupId}`);
  const add = page.getByRole('button', { name: 'Add', exact: true });

  await openAddDrawer(page, 'Category');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/categories\\?group=${groupId}$`));
  await expect(add).toBeFocused();

  const drawer = await openAddDrawer(page, 'Category group');
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/categories\\?group=${groupId}$`));
  await expect(add).toBeFocused();
});

test('manages Category groups and Categories under the flow', async ({ page }) => {
  // The E2E database is shared by the whole run: every name below is unique to this test.
  const suffix = Date.now().toString(36);
  const travel = `Travel ${suffix}`;
  const leisure = `Leisure ${suffix}`;
  const flights = `Flights ${suffix}`;
  const hotels = `Hotels ${suffix}`;
  page.on('dialog', (dialog) => dialog.accept());

  // No group is open by default; the flow names every group, the Income ones apart
  await page.goto('/categories');
  const groupList = page.getByRole('navigation', { name: 'Category groups' });
  await expect(
    groupList
      .getByRole('list', { name: 'Income groups' })
      .getByRole('link', { name: 'Income', exact: true }),
  ).toBeVisible();
  await expect(groupList.locator('[aria-current]')).toHaveCount(0);
  await expect(page.getByRole('region', { name: /^Group / })).toHaveCount(0);

  // A new group opens straight away, ready for its Categories
  await addCategoryGroup(page, travel, 'Expense');
  await expect(page).toHaveURL(/\?group=/);
  await expect(groupList.getByRole('link', { name: travel })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await addCategory(page, travel, flights);
  await addCategory(page, travel, hotels);

  // Reorder within the group from the row menu
  const travelGroup = page.getByRole('region', { name: `Group ${travel}` });
  const rows = travelGroup
    .getByRole('list', { name: `Categories of ${travel}` })
    .getByRole('listitem');
  await travelGroup.getByLabel(`Actions for ${hotels}`).click();
  await travelGroup.getByRole('button', { name: 'Move up' }).click();
  await expect(rows.first()).toHaveAccessibleName(hotels);

  // Rename in its Edit drawer, opened from the row menu, which closes; focus goes back to it
  await travelGroup.getByRole('link', { name: `Edit ${hotels}`, exact: true }).click();
  const edit = editDrawer(page, 'Category');
  await edit.getByLabel('Category name').fill(`${hotels} and B&B`);
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  await expect(rows.first()).toHaveAccessibleName(`${hotels} and B&B`);
  await expect(travelGroup.getByRole('button', { name: 'Move up' })).toBeHidden();
  await expect(travelGroup.getByLabel(`Actions for ${hotels} and B&B`)).toBeFocused();

  // Move a Category to another group, which then lists it
  await addCategoryGroup(page, leisure, 'Expense');
  await groupList.getByRole('link', { name: travel }).click();
  await travelGroup.getByLabel(`Actions for ${flights}`).click();
  await chooseOption(travelGroup.getByLabel(`Move ${flights} to`), leisure);
  await travelGroup.getByRole('button', { name: 'Move', exact: true }).click();
  await expect(travelGroup.getByRole('listitem', { name: flights })).toHaveCount(0);
  await groupList.getByRole('link', { name: leisure }).click();
  const leisureGroup = page.getByRole('region', { name: `Group ${leisure}` });
  await expect(leisureGroup.getByRole('listitem', { name: flights })).toBeVisible();

  // Merge it back into the renamed Category, which empties this group
  await leisureGroup.getByLabel(`Actions for ${flights}`).click();
  await chooseOption(leisureGroup.getByLabel(`Merge ${flights} into`), `${hotels} and B&B`);
  await leisureGroup.getByRole('button', { name: 'Merge' }).click();
  await expect(leisureGroup.getByText('No Categories yet.')).toBeVisible();

  // An empty group can be deleted; the page goes back to the flow alone
  await openEditDrawer(page, leisureGroup, 'Category group', 'Edit group').then((drawer) =>
    drawer.getByRole('button', { name: 'Delete group' }).click(),
  );
  await expect(groupList.getByRole('link', { name: leisure })).toHaveCount(0);
  await expect(page).toHaveURL(/\/categories$/);
  await expect(page.getByRole('region', { name: /^Group / })).toHaveCount(0);

  // Delete the remaining Category
  await groupList.getByRole('link', { name: travel }).click();
  await travelGroup.getByLabel(`Actions for ${hotels} and B&B`).click();
  await travelGroup.getByRole('link', { name: `Edit ${hotels} and B&B`, exact: true }).click();
  await edit.getByRole('button', { name: 'Delete Category' }).click();
  await expect(travelGroup.getByText('No Categories yet.')).toBeVisible();
  await expect(edit).toBeHidden();
  await expect(page).not.toHaveURL(/edit=/);
});

test('reads a group over its Period: its total, its bars by Category and its latest Transactions', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const groupName = `Home ${suffix}`;
  const rent = `Rent ${suffix}`;
  const power = `Power ${suffix}`;
  const today = swissToday();
  const groupId = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Home bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Home account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: groupName, type: 'expense' });
    const rentCategory = await createCategory(ctx, { groupId: group.id, name: rent });
    const powerCategory = await createCategory(ctx, { groupId: group.id, name: power });
    const book = (bookingDate: string, amountMinor: number, description: string) =>
      createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate,
        amountMinor,
        description,
      });
    const january = await book(today, -150000, `RENT ${suffix}`);
    await editClassification(ctx, january.id, { categoryId: rentCategory.id });
    // One Transaction split across both Categories of the group: counted once for the group.
    const bill = await book(addDays(today, -40), -12000, `BILL ${suffix}`);
    await splitTransaction(ctx, bill.id, [
      { amountMinor: -10000, categoryId: rentCategory.id },
      { amountMinor: -2000, categoryId: powerCategory.id },
    ]);
    // Long before the Period: left out of the totals.
    const old = await book(addDays(today, -800), -99900, `OLD ${suffix}`);
    await editClassification(ctx, old.id, { categoryId: powerCategory.id });
    return group.id;
  });

  await page.goto(`/categories?group=${groupId}`);
  const groupList = page.getByRole('navigation', { name: 'Category groups' });
  // Among the money out, unsigned; unfolded into its Categories
  const node = groupList
    .getByRole('list', { name: 'Money out' })
    .getByRole('link', { name: new RegExp(groupName) });
  await expect(node).toContainText("CHF 1'620");
  await expect(node).toHaveAttribute('aria-current', 'page');
  const unfolded = groupList.getByRole('list', { name: 'Categories of the open group' });
  await expect(unfolded.getByRole('link')).toHaveText([
    new RegExp(`${rent}.*1'600`),
    new RegExp(`${power}.*20`),
  ]);

  const pane = page.getByRole('region', { name: `Group ${groupName}` });
  await expect(pane.getByText("CHF -1'620 · 2 Transactions · Last 12 months")).toBeVisible();
  const chart = pane.getByRole('figure', { name: `${groupName} by month` });
  // Every bar opens the group's Transactions in its Interval, and the bars take Tab once.
  const bars = chart.getByRole('link');
  await expect(bars).toHaveCount(ROLLING_MONTHS);
  await expect(chart.locator('a[tabindex="0"]')).toHaveCount(1);
  await expect(bars.first()).toHaveAttribute('href', new RegExp(`groupId=${groupId}`));
  await expect(
    pane.getByRole('list', { name: `Recent Transactions of ${groupName}` }).getByRole('listitem'),
  ).toHaveCount(2);

  // A Category narrows the total, the bars (now links to its Transactions) and the list
  await pane.getByRole('link', { name: power, exact: true }).click();
  await expect(page).toHaveURL(/category=/);
  await expect(pane.getByText('CHF -20 · 1 Transaction · Last 12 months')).toBeVisible();
  await expect(
    pane.getByRole('figure', { name: `${power} by month` }).getByRole('link'),
  ).toHaveCount(ROLLING_MONTHS);
  await expect(
    pane.getByRole('list', { name: `Recent Transactions of ${power}` }).getByRole('listitem'),
  ).toHaveCount(1);
  // Of all time, the one before the Period included
  await expect(pane.getByRole('link', { name: 'All 2 Transactions' })).toBeVisible();

  // Another Period keeps the group and the Category
  await page
    .getByRole('form', { name: 'Categories Period' })
    .getByRole('link', { name: /^All,/ })
    .click();
  await expect(page).toHaveURL(/period=all-time/);
  await expect(page).toHaveURL(/category=/);
  await expect(pane.getByText(/^CHF -1'019 · 2 Transactions · /)).toBeVisible();

  // Escape, or the link beside the total, clears the Category
  await expect(pane.getByRole('link', { name: `Show all of ${groupName}` })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/category=/);
  await expect(pane.getByText(/^Narrowed to/)).toHaveCount(0);

  // The flow opens a Category too, and folds back: the Category, then the group
  await unfolded.getByRole('link', { name: new RegExp(power) }).click();
  await expect(page).toHaveURL(/category=/);
  await expect(pane.getByText(/^Narrowed to/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pane.getByText(/^Narrowed to/)).toHaveCount(0);
  await node.click();
  await expect(page).not.toHaveURL(/group=/);
  await expect(pane).toHaveCount(0);
  await expect(unfolded.getByRole('link')).toHaveCount(0);

  // On a phone the open group is drawn alone, within the screen
  await page.setViewportSize({ width: 390, height: 850 });
  await node.click();
  await expect(unfolded.getByRole('link')).toHaveCount(2);
  await expect(groupList.getByRole('list', { name: 'Money out' }).getByRole('link')).toHaveCount(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  await expect(pane).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pane).toHaveCount(0);
});

test('Edit group starts from the group it is on, not the one read before it', async ({ page }) => {
  const suffix = Date.now().toString(36);
  const salary = `Salary ${suffix}`;
  const food = `Food ${suffix}`;
  await withServices(async (ctx) => {
    await createCategoryGroup(ctx, { name: salary, type: 'income' });
    await createCategoryGroup(ctx, { name: food, type: 'expense' });
  });

  await page.goto('/categories');
  const groupList = page.getByRole('navigation', { name: 'Category groups' });
  await groupList.getByRole('link', { name: salary }).click();
  const salaryPane = page.getByRole('region', { name: `Group ${salary}` });
  const edit = await openEditDrawer(page, salaryPane, 'Category group', 'Edit group');
  await expect(edit.getByLabel('Type')).toHaveText('Income');
  await edit.getByRole('button', { name: 'Cancel' }).click();
  await expect(edit).toBeHidden();

  await groupList.getByRole('link', { name: food }).click();
  const foodPane = page.getByRole('region', { name: `Group ${food}` });
  await openEditDrawer(page, foodPane, 'Category group', 'Edit group');
  await expect(edit.getByLabel('Group name')).toHaveValue(food);
  await expect(edit.getByLabel('Type')).toHaveText('Expense');
});

test('a Category with Transactions offers merging, not deleting', async ({ page }) => {
  const suffix = Date.now().toString(36);
  const groupName = `Used ${suffix}`;
  const used = `Used category ${suffix}`;
  const groupId = await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Used bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Used account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: groupName, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: used });
    const transaction = await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: swissToday(),
      amountMinor: -1000,
      description: `USED ${suffix}`,
    });
    await editClassification(ctx, transaction.id, { categoryId: category.id });
    return group.id;
  });

  await page.goto(`/categories?group=${groupId}`);
  const pane = page.getByRole('region', { name: `Group ${groupName}` });
  await pane.getByLabel(`Actions for ${used}`).click();
  await expect(pane.getByLabel(`Merge ${used} into`)).toBeVisible();
  const edit = await openEditDrawer(page, pane, 'Category', `Edit ${used}`);
  await expect(edit.getByLabel('Category name')).toHaveValue(used);
  await expect(edit.getByRole('button', { name: 'Delete Category' })).toHaveCount(0);
  await expect(
    edit.getByText('1 Transaction uses it. Merge it into another Category to delete it.'),
  ).toBeVisible();
});
