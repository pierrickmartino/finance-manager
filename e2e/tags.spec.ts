import path from 'node:path';
import { openEditDrawer, openMergeMenu } from './support/edit-drawer';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { addDays, monthsEarlier } from '../src/lib/dates';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { createTag } from '../src/server/services/tags';
import { editClassification, splitTransaction } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { linkTransfer, transactionSide } from '../src/server/services/transfers';
import {
  accountListEntry,
  chooseOption,
  openAccountManage,
  openAddAccount,
} from './support/accounts';
import { addExpenseCategory } from './support/categories';
import { setAsideEurRates } from './support/eur-rates';
import { withServices } from './support/services';
import { addTag, addTagDrawer, tagLane, tagLaneRow, tagLanes } from './support/tags';
import { chooseCategory, openMoreFilters, openTransaction } from './support/transactions';

const UBS_OCTOBER = path.join(
  import.meta.dirname,
  '../test/fixtures/import/ubs/ubs-chf-2025-10.csv',
);

function addTagButton(page: Page): Locator {
  return page.getByRole('link', { name: 'Add Tag' });
}

test('Add Tag sits at the right of the title row; the old New Tag form is gone', async ({
  page,
}) => {
  await page.goto('/tags');

  const title = (await page.getByRole('heading', { name: 'Tags', level: 1 }).boundingBox())!;
  const button = (await addTagButton(page).boundingBox())!;
  expect(button.x, 'right of the title').toBeGreaterThan(title.x + title.width);
  await expect(page.getByText('+ New Tag')).toHaveCount(0);
  await expect(page.getByRole('form', { name: 'New Tag' })).toHaveCount(0);

  await addTagButton(page).click();
  await expect(addTagDrawer(page)).toBeVisible();
  await expect(page).toHaveURL(/\/tags\?add=tag$/);
  await page.keyboard.press('Escape');
  await expect(addTagDrawer(page)).toBeHidden();
  await expect(page).toHaveURL(/\/tags$/);
  await expect(addTagButton(page)).toBeFocused();
});

test('creates a Tag from the Add drawer, announces it and shows it, the filter kept', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const name = `Holidays ${suffix}`;
  await page.goto(`/tags?q=${suffix}`);

  await addTagButton(page).click();
  const drawer = addTagDrawer(page);
  await drawer.getByLabel('Tag name').fill(name);
  await drawer.getByRole('button', { name: 'Add Tag' }).click();

  await expect(drawer).toBeHidden();
  await expect(page.getByRole('status').filter({ hasText: `Tag ${name} added.` })).toHaveCount(1);
  await expect(page).toHaveURL(new RegExp(`/tags\\?q=${suffix}&tag=[0-9a-f-]+$`));
  await expect(tagLane(page, name)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('region', { name: `Tag ${name}` })).toContainText('Unused');
});

test('keeps the drawer open with the reason a Tag could not be created', async ({ page }) => {
  const name = `Dup ${Date.now().toString(36)}`;
  await addTag(page, name);

  await page.goto('/tags?add=tag');
  const drawer = addTagDrawer(page);
  await drawer.getByLabel('Tag name').fill(name);
  await drawer.getByRole('button', { name: 'Add Tag' }).click();

  await expect(drawer.getByText(`A Tag named "${name}" already exists`)).toHaveRole('alert');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel('Tag name')).toHaveValue(name);
});

test('manages Tags on their timeline, with each Tag’s totals and latest Transactions', async ({
  page,
}) => {
  // The E2E database is shared by the whole run: every name below is unique to this test.
  const suffix = Date.now().toString(36);
  const bankName = `Tags bank ${suffix}`;
  const accountName = `Tags account ${suffix}`;
  const groupName = `Tags group ${suffix}`;
  const categoryName = `Phone ${suffix}`;
  const telecom = `Telco ${suffix}`;
  const work = `Work ${suffix}`;
  const unused = `Unused ${suffix}`;
  page.on('dialog', (dialog) => void dialog.accept());

  await addExpenseCategory(page, groupName, categoryName);
  await page.goto('/banks?add=bank');
  await page.getByLabel('Bank name').fill(bankName);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(
    page.getByRole('main').getByRole('listitem').filter({ hasText: bankName }),
  ).toBeVisible();
  const accountForm = await openAddAccount(page);
  await chooseOption(accountForm.getByLabel('Bank'), bankName);
  await accountForm.getByLabel('Account name').fill(accountName);
  await chooseOption(accountForm.getByLabel('Import format'), 'UBS CSV');
  await accountForm.getByRole('button', { name: 'Add Account' }).click();
  await expect(accountListEntry(page, accountName)).toBeVisible();
  await openAccountManage(page, accountName);
  await page.getByLabel('Bank file (UBS CSV)').setInputFiles(UBS_OCTOBER);
  await page.getByRole('button', { name: 'Preview import' }).click();
  await page.getByRole('button', { name: 'Commit import (14 new)' }).click();
  await expect(page.getByRole('heading', { name: accountName })).toBeVisible();

  // Tag an imported Transaction (a new Tag is created as it is typed)
  await page.goto('/transactions');
  const search = await openMoreFilters(page);
  await chooseOption(search.getByLabel('Account', { exact: true }), accountName);
  await search.getByLabel('Search').fill('telecom');
  await search.getByRole('button', { name: 'Search' }).click();
  await openTransaction(
    page,
    page.getByRole('table', { name: 'Transactions' }).locator('tbody tr').first(),
  );
  const classification = page.getByRole('form', { name: 'Classification' });
  await chooseCategory(classification, categoryName);
  await classification.getByLabel('Tags').fill(telecom);
  await classification.getByRole('button', { name: 'Save classification' }).click();
  await expect(page.getByRole('list', { name: 'Locked fields' })).toBeVisible();

  // The filter narrows the list; picking a Tag shows its totals, Categories and Transactions
  await page.goto('/tags');
  const filter = page.getByLabel('Filter Tags');
  await filter.fill(suffix);
  await filter.press('Enter');
  await expect(page).toHaveURL(/q=/);
  const telecomPane = page.getByRole('region', { name: `Tag ${telecom}` });
  await expect(telecomPane).toHaveCount(0);
  await tagLane(page, telecom).click();
  await expect(tagLane(page, telecom)).toHaveAttribute('aria-expanded', 'true');
  await expect(telecomPane.getByRole('link', { name: '1 Transaction' })).toBeVisible();
  await expect(telecomPane.getByRole('term')).toHaveText('Total · All time');
  const total = telecomPane.getByRole('definition').first();
  await expect(total).toHaveText(/^CHF\s*-[\d'’.]+$/);
  await expect(telecomPane.getByRole('definition').nth(1)).toHaveText(/^out [^-].* · in 0 /);
  // The lane gives the same total beside the name
  await expect(tagLaneRow(page, telecom)).toContainText(await total.innerText());
  await expect(
    telecomPane.getByRole('list', { name: `Categories of ${telecom}` }).getByRole('listitem'),
  ).toHaveText(new RegExp(`^${groupName} › ${categoryName} -[\\d'’.]+$`));
  await expect(
    telecomPane
      .getByRole('list', { name: `Recent Transactions of ${telecom}` })
      .getByRole('listitem'),
  ).toHaveCount(1);

  // The Period changes in the URL, the Tag and filter kept; a Tag with nothing in it says so
  await page
    .getByRole('form', { name: 'Tags Period' })
    .getByRole('link', { name: 'Last 30 days' })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/tags\\?tag=[0-9a-f-]+&q=${suffix}&period=rolling-30-days$`),
  );
  await expect(telecomPane).toContainText('Total · Last 30 days');
  await expect(telecomPane).toContainText('No activity in the Period');
  await expect(tagLaneRow(page, telecom)).toContainText('Nothing counted');

  // Filtering closes the open Tag; filtering, then picking a Tag, keeps the Period
  await filter.fill(telecom);
  await filter.press('Enter');
  await expect(page).toHaveURL(/q=Telco/);
  await expect(page).toHaveURL(/period=rolling-30-days/);
  await expect(page).not.toHaveURL(/tag=/);
  await tagLane(page, telecom).click();
  await expect(page).toHaveURL(/period=rolling-30-days/);

  // A new Tag opens straight away; it has no Transactions yet
  await addTag(page, work);
  await expect(page).toHaveURL(/\?tag=/);
  await expect(page.getByRole('region', { name: `Tag ${work}` })).toContainText('Unused');

  // Merging moves the Transactions and opens the Tag merged into
  await page.goto(`/tags?q=${suffix}&period=year-to-date`);
  await tagLane(page, telecom).click();
  await openMergeMenu(telecomPane);
  await telecomPane.getByRole('combobox', { name: `Merge ${telecom} into` }).click();
  await page.getByRole('option', { name: work }).click();
  await expect(telecomPane.getByRole('combobox', { name: `Merge ${telecom} into` })).toHaveText(
    work,
  );
  await telecomPane.getByRole('button', { name: 'Merge' }).click();
  const workPane = page.getByRole('region', { name: `Tag ${work}` });
  await expect(workPane.getByRole('link', { name: '1 Transaction' })).toBeVisible();
  await expect(tagLane(page, telecom)).toHaveCount(0);
  await expect(page).toHaveURL(
    new RegExp(`/tags\\?tag=[0-9a-f-]+&q=${suffix}&period=year-to-date$`),
  );

  // Rename in the Edit drawer
  const edit = await openEditDrawer(page, workPane, 'Tag');
  await edit.getByLabel('Tag name').fill(`${work} trips`);
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole('region', { name: `Tag ${work} trips` })).toBeVisible();
  await expect(page).toHaveURL(/period=year-to-date$/);

  // Add, then delete from the drawer: both keep the filter and the Period
  await addTagButton(page).click();
  await addTagDrawer(page).getByLabel('Tag name').fill(unused);
  await addTagDrawer(page).getByRole('button', { name: 'Add Tag' }).click();
  const unusedPane = page.getByRole('region', { name: `Tag ${unused}` });
  await expect(unusedPane).toBeVisible();
  await expect(page).toHaveURL(/period=year-to-date/);
  await openEditDrawer(page, unusedPane, 'Tag');
  await edit.getByRole('button', { name: 'Delete Tag' }).click();
  await expect(page.getByRole('region', { name: `Tag ${unused}` })).toHaveCount(0);
  await expect(tagLane(page, unused)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/tags\\?q=${suffix}&period=year-to-date$`));
});

test('orders the Tags latest first, A-Z or by largest spend, keeping the order through Period, Tag and filter', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const names = {
    idle: `Aaa idle ${suffix}`,
    refunded: `Bbb refunded ${suffix}`,
    small: `Ccc small ${suffix}`,
    large: `Zzz large ${suffix}`,
  };
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Tag order bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Tag order account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    await createTag(ctx, names.idle);
    for (const [name, amountMinor, monthsAgo] of [
      [names.refunded, 5000, 2],
      [names.small, -1000, 0],
      [names.large, -90000, 1],
    ] as const) {
      const tag = await createTag(ctx, name);
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: monthsEarlier(swissToday(), monthsAgo),
        amountMinor,
        description: `${name} charge`,
      });
      await editClassification(ctx, transaction.id, { tagIds: [tag.id] });
    }
  });
  const inOrder = (...expected: string[]) => expected.map((name) => new RegExp(name));

  await page.goto(`/tags?q=${suffix}`);
  const rows = tagLanes(page).getByRole('heading', { level: 2 });
  await expect(rows).toHaveText(inOrder(names.small, names.large, names.refunded, names.idle));
  await page.getByRole('link', { name: 'A–Z' }).click();
  await expect(page).toHaveURL(new RegExp(`q=${suffix}&sort=name$`));
  await expect(rows).toHaveText(inOrder(names.idle, names.refunded, names.small, names.large));

  // The largest spend first, then the smaller one, the one in credit, and the one with nothing.
  const bySpend = inOrder(names.large, names.small, names.refunded, names.idle);
  await page.getByRole('link', { name: 'Largest spend' }).click();
  await expect(page).toHaveURL(new RegExp(`q=${suffix}&sort=spend$`));
  await expect(rows).toHaveText(bySpend);

  // Another Tag, another Period and another filter each keep the order.
  await tagLane(page, names.small).click();
  await expect(page.getByRole('region', { name: `Tag ${names.small}` })).toBeVisible();
  await expect(page).toHaveURL(/sort=spend/);
  await page
    .getByRole('form', { name: 'Tags Period' })
    .getByRole('link', { name: 'Last 12 months' })
    .click();
  await expect(page).toHaveURL(/sort=spend&period=rolling-12-months$/);
  await expect(rows).toHaveText(bySpend);
  await page.getByRole('search').getByRole('button', { name: 'Clear' }).click();
  await expect(page).not.toHaveURL(/q=/);
  await expect(page.getByLabel('Filter Tags')).toHaveValue('');
  await page.getByLabel('Filter Tags').fill(suffix);
  await page.getByLabel('Filter Tags').press('Enter');
  await expect(page).toHaveURL(new RegExp(`q=${suffix}&sort=spend&period=rolling-12-months$`));
  await expect(rows).toHaveText(bySpend);
});

test('a Tag opens under its lane, brought into view, and closes on a second click', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const names = Array.from(
    { length: 20 },
    (_, i) => `Phone ${String(i).padStart(2, '0')} ${suffix}`,
  );
  await withServices(async (ctx) => {
    for (const name of names) await createTag(ctx, name);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const paneOf = (name: string) => page.getByRole('region', { name: `Tag ${name}` });

  await page.goto(`/tags?q=${suffix}`);
  await expect(tagLane(page, names[0]!)).toBeVisible();
  await expect(page.getByRole('region', { name: /^Tag / })).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await tagLane(page, names[19]!).click();
  await expect(page).toHaveURL(/tag=/);
  await expect(paneOf(names[19]!)).toBeInViewport({ ratio: 0.9 });

  // A way back to an open Tag shows it too.
  await page.reload();
  await expect(paneOf(names[19]!)).toBeInViewport();

  await tagLane(page, names[19]!).click();
  await expect(paneOf(names[19]!)).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/tags\\?q=${suffix}$`));
  await expect(tagLane(page, names[19]!)).toHaveAttribute('aria-expanded', 'false');
});

/**
 * Seeds a Tag on nothing but what its total leaves out: a Transfer side between two EUR Accounts
 * and, on one Split line only, a EUR purchase.
 */
async function seedLeftOutTag(suffix: string): Promise<{ tagId: string; purchase: string }> {
  const purchase = `Tiles ${suffix}`;
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Left out bank ${suffix}` });
    const [current, savings] = await Promise.all(
      ['Current', 'Savings'].map((name) =>
        createAccount(ctx, {
          bankId: bank.id,
          name: `${name} ${suffix}`,
          currency: 'EUR',
          iban: null,
          kind: 'current',
          importFormat: 'ofx',
          openingBalanceMinor: 0,
        }),
      ),
    );
    const group = await createCategoryGroup(ctx, { name: `Home ${suffix}`, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: 'Works' });
    const tag = await createTag(ctx, `Left out ${suffix}`);
    const book = (accountId: string, amountMinor: number, description: string) =>
      createManualTransaction(ctx, {
        accountId,
        bookingDate: addDays(swissToday(), -3),
        amountMinor,
        description,
      });
    const bought = await book(current!.id, -9000, purchase);
    const debit = await book(current!.id, -5000, `To savings ${suffix}`);
    const credit = await book(savings!.id, 5000, `From current ${suffix}`);
    await splitTransaction(ctx, bought.id, [
      { amountMinor: -6000, categoryId: category.id, tagIds: [tag.id] },
      { amountMinor: -3000, categoryId: category.id },
    ]);
    await editClassification(ctx, debit.id, { tagIds: [tag.id] });
    await linkTransfer(ctx, { sides: [transactionSide(debit.id), transactionSide(credit.id)] });
    return { tagId: tag.id, purchase };
  });
}

test('says what a Tag total leaves out, even all of it, and opens the Transactions with no FX rate', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const { tagId, purchase } = await seedLeftOutTag(suffix);
  const restore = await setAsideEurRates();
  try {
    await page.goto(`/tags?tag=${tagId}`);
    const pane = page.getByRole('region', { name: `Tag Left out ${suffix}` });

    await expect(pane).toContainText('Nothing counted in the Period');
    await expect(pane).toContainText('1 tagged Transfer side is not counted.');
    // Not the only status: the Edit drawer keeps one of its own, empty until it has something to say.
    await expect(
      pane.getByRole('status').filter({ hasText: '1 Transaction left out: no FX rate yet' }),
    ).toBeVisible();
    const name = `Left out ${suffix}`;
    await expect(tagLaneRow(page, name)).toContainText('Nothing counted');
    await expect(tagLane(page, name)).toHaveAccessibleDescription(
      '0 Transactions counted in the Period',
    );

    await pane.getByRole('link', { name: 'See it in Transactions' }).click();
    const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(purchase);
  } finally {
    await withServices(restore);
  }
});

/** A Tag on CHF -30 of a split CHF -50 bill and on a CHF 10 refund, both booked today. */
async function seedRenovation(suffix: string): Promise<string> {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Renovation bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Renovation account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Renovation ${suffix}`, type: 'expense' });
    const works = await createCategory(ctx, { groupId: group.id, name: 'Works' });
    const tag = await createTag(ctx, `Renovation ${suffix}`);
    const book = (amountMinor: number, description: string) =>
      createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: swissToday(),
        amountMinor,
        description: `${description} ${suffix}`,
      });
    const bill = await book(-50_00, 'Bill');
    await splitTransaction(ctx, bill.id, [
      { amountMinor: -30_00, categoryId: works.id, tagNames: [tag.name] },
      { amountMinor: -20_00, categoryId: works.id },
    ]);
    const refund = await book(10_00, 'Refund');
    await editClassification(ctx, refund.id, { tagIds: [tag.id] });
    return tag.name;
  });
}

test('opens the Transactions behind a Tag’s total, out and in, and returns to the same place', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const name = await seedRenovation(suffix);
  await page.goto(`/tags?q=${suffix}&sort=spend&period=rolling-30-days`);
  await tagLane(page, name).click();
  const pane = page.getByRole('region', { name: `Tag ${name}` });
  const rows = page.locator('tbody tr');

  for (const { figure, headline, counted } of [
    { figure: /^CHF\s*-20$/, headline: /^2 Transactions, total CHF\s*-20\.00$/, counted: 2 },
    { figure: /^out 30$/, headline: /^1 Transaction, total CHF\s*-30\.00$/, counted: 1 },
    { figure: /^in 10$/, headline: /^1 Transaction, total CHF\s*10\.00$/, counted: 1 },
  ]) {
    await pane.getByRole('definition').getByRole('link', { name: figure }).click();
    await expect(page.getByRole('status').filter({ hasText: headline })).toBeVisible();
    await expect(rows).toHaveCount(counted);

    await page.getByRole('link', { name: 'Back to Tags' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/tags\\?tag=[0-9a-f-]+&q=${suffix}&sort=spend&period=rolling-30-days$`),
    );
    await expect(pane).toContainText('Total · Last 30 days');
  }
});

test('opens the Transactions behind a Tag’s Category and returns to the same Tag and Period', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const name = await seedRenovation(suffix);
  await page.goto(`/tags?q=${suffix}`);
  await tagLane(page, name).click();
  const pane = page.getByRole('region', { name: `Tag ${name}` });
  await expect(pane).toBeVisible();
  await page
    .getByRole('form', { name: 'Tags Period' })
    .getByRole('link', { name: 'Last 30 days' })
    .click();
  await expect(pane).toContainText('Total · Last 30 days');

  // Unclassified comes last, though it is money in: the two add up to the total, CHF -20.00.
  const categories = pane.getByRole('list', { name: `Categories of ${name}` });
  await expect(categories.getByRole('listitem')).toHaveText([
    `Renovation ${suffix} › Works -30`,
    'Unclassified 10',
  ]);

  for (const { row, headline } of [
    { row: /Works/, headline: /^1 Transaction, total CHF\s*-30\.00$/ },
    { row: /^Unclassified/, headline: /^1 Transaction, total CHF\s*10\.00$/ },
  ]) {
    await categories.getByRole('link', { name: row }).click();
    await expect(page.getByRole('status').filter({ hasText: headline })).toBeVisible();
    await expect(page.locator('tbody tr')).toHaveCount(1);

    await page.getByRole('link', { name: 'Back to Tags' }).click();
    await expect(page).toHaveURL(
      new RegExp(`/tags\\?tag=[0-9a-f-]+&q=${suffix}&period=rolling-30-days$`),
    );
    await expect(pane).toContainText('Total · Last 30 days');
  }
});

/** The widest an Interval's bar is drawn (docs/design-system/charts.md, "Charts"). */
const MAX_BAR_WIDTH_PX = 96;

/** A Tag on CHF -90 four months ago, a CHF 20 refund two months ago and CHF -40 today. */
async function seedTrendTag(suffix: string): Promise<string> {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Trend bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Trend account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const tag = await createTag(ctx, `Trend ${suffix}`);
    const today = swissToday();
    for (const { bookingDate, amountMinor } of [
      { bookingDate: monthsEarlier(today, 4), amountMinor: -90_00 },
      { bookingDate: monthsEarlier(today, 2), amountMinor: 20_00 },
      { bookingDate: today, amountMinor: -40_00 },
    ]) {
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate,
        amountMinor,
        description: `Works ${suffix}`,
      });
      await editClassification(ctx, transaction.id, { tagIds: [tag.id] });
    }
    return tag.name;
  });
}

test('draws a Tag’s own months under All time, each bar opening its Transactions', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const name = await seedTrendTag(suffix);
  await page.goto(`/tags?q=${suffix}`);
  await tagLane(page, name).click();
  const pane = page.getByRole('region', { name: `Tag ${name}` });
  const bars = pane.getByRole('figure', { name: `${name} by month` }).getByRole('link');

  // From the first booking's month to today's, the empty ones between kept.
  await expect(bars).toHaveCount(5);
  const amounts = [
    /-90\.00$/,
    /[^\d]0\.00$/,
    /[^-]20\.00$/,
    /[^\d]0\.00$/,
    /to date: CHF\s*-40\.00$/,
  ];
  for (const [i, amount] of amounts.entries()) {
    await expect(bars.nth(i)).toHaveAccessibleName(amount);
  }

  // By keyboard: one Tab stop, the arrow keys walking the bars, Enter opening one.
  await bars.first().focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(bars.nth(2)).toBeFocused();
  await page.keyboard.press('Enter');
  const headline = page
    .getByRole('status')
    .filter({ hasText: /^1 Transaction, total CHF\s*20\.00$/ });
  await expect(headline).toBeVisible();

  await page.getByRole('link', { name: 'Back to Tags' }).click();
  await expect(page).toHaveURL(new RegExp(`/tags\\?tag=[0-9a-f-]+&q=${suffix}$`));
  await expect(bars).toHaveCount(5);

  // On a phone the chart stays inside the page.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(bars.last()).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // Nothing is drawn when the Period holds nothing.
  await withServices(async (ctx) => {
    await createTag(ctx, `Idle ${suffix}`);
  });
  await page.goto(`/tags?q=${encodeURIComponent(`Idle ${suffix}`)}`);
  await tagLane(page, `Idle ${suffix}`).click();
  await expect(page.getByRole('region', { name: `Tag Idle ${suffix}` })).toContainText(
    'No activity in the Period',
  );
  await expect(page.getByRole('figure')).toHaveCount(0);
});

test('keeps the only bar of a Tag within one month slim, its whole width still a link', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const name = await seedTrendTag(suffix);
  await page.goto(`/tags?q=${suffix}&period=rolling-30-days`);
  await tagLane(page, name).click();
  const bars = page.getByRole('figure', { name: `${name} by month` }).getByRole('link');
  await expect(bars).toHaveCount(1);

  const link = (await bars.first().boundingBox())!;
  const mark = (await bars.first().locator('[data-partial]').boundingBox())!;
  expect(mark.width).toBeLessThanOrEqual(MAX_BAR_WIDTH_PX);
  expect(link.width).toBeGreaterThan(MAX_BAR_WIDTH_PX * 2);
  // Centred, over its label and under its plate.
  expect(Math.abs(mark.x + mark.width / 2 - (link.x + link.width / 2))).toBeLessThanOrEqual(1);
});

test('reads one month across the Tags, by keyboard and by pointer', async ({ page }) => {
  const suffix = Date.now().toString(36);
  const name = await seedTrendTag(suffix);
  const idle = `Idle ${suffix}`;
  await withServices(async (ctx) => {
    await createTag(ctx, idle);
  });
  await page.goto(`/tags?q=${suffix}&period=rolling-12-months`);
  const row = tagLaneRow(page, name);
  await expect(row).toContainText(/CHF\s*-110/);

  // The slider stands at the last month; two back is the refund's.
  const slider = page.getByRole('slider', { name: 'Read one month across the Tags' });
  await expect(slider).toHaveAttribute('aria-valuetext', 'The whole Period');
  await slider.focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(row).toContainText(/CHF\s*20/);
  await expect(tagLaneRow(page, idle)).toContainText('—');
  await page.keyboard.press('Escape');
  await expect(row).toContainText(/CHF\s*-110/);
  await expect(slider).toHaveAttribute('aria-valuetext', 'The whole Period');

  // Pointing at the lane's last bar reads its month; leaving the lanes, the whole Period again.
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + box.width - 3, (await row.boundingBox())!.y + 10);
  await expect(row).toContainText(/CHF\s*-40/);
  await page.mouse.move(0, 0);
  await expect(row).toContainText(/CHF\s*-110/);
});
