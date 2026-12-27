import { expect, test, type Locator } from '@playwright/test';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { splitTransaction } from '../src/server/services/transactions/split';
import {
  linkTransfer,
  splitLineSide,
  transactionSide,
  unlinkTransfer,
} from '../src/server/services/transfers';
import { addExpenseCategory } from './support/categories';
import { withServices } from './support/services';
import { openTransaction } from './support/transactions';

/** The search box of the dock's Category picker. */
const categorySearch = (dock: Locator): Locator =>
  dock.getByRole('dialog', { name: 'Set Category' }).getByRole('combobox');

/** Picks a Category in the dock's open picker. */
async function chooseInDock(dock: Locator, categoryName: string): Promise<void> {
  await categorySearch(dock).fill(categoryName);
  await dock.getByRole('option', { name: categoryName }).click();
}

/** A Bank and a manual Account holding these Manual transactions, seeded: only the view is under test. */
async function seedManualAccount(
  suffix: number,
  transactions: { amountMinor: number; description: string }[],
): Promise<void> {
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Unclassified bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name: `Unclassified account ${suffix}`,
      currency: 'CHF',
      kind: 'current',
      openingBalanceMinor: 0,
    });
    for (const transaction of transactions) {
      await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: '2025-04-02',
        ...transaction,
      });
    }
  });
}

test('classifies a whole group and selected Transactions from the Unclassified view', async ({
  page,
}) => {
  // The E2E database is shared by the whole run: every name below is unique to this test.
  const suffix = Date.now();
  const groupName = `Eating out ${suffix}`;
  const categoryName = `Coffee ${suffix}`;
  const snacks = `Snacks ${suffix}`;
  const treats = `Treats ${suffix}`;

  await addExpenseCategory(page, groupName, categoryName);

  // Two spellings of one description, and a group of three others
  await seedManualAccount(suffix, [
    { amountMinor: -450, description: `CAFÉ ROSE ${suffix}` },
    { amountMinor: -520, description: `Cafe  Rose ${suffix}` },
    { amountMinor: -200, description: `Kiosk ${suffix}` },
    { amountMinor: -300, description: `Kiosk ${suffix}` },
    { amountMinor: -400, description: `Kiosk ${suffix}` },
  ]);

  // The progress figure
  await page.goto('/unclassified');
  const progress = page.getByRole('region', { name: 'Classification progress' });
  await expect(progress).toContainText(/\d+\.\d% of Transactions Unclassified/);
  await expect(progress).toContainText('Target: 2.0% or less.');

  // Open the group (the deep link the group's row points to), select all of it, set a Category
  await page.goto(`/unclassified?group=${encodeURIComponent(`cafe rose ${suffix}`)}`);
  const cafe = page.getByRole('article', {
    name: new RegExp(`^Group (CAFÉ|Cafe) Rose ${suffix}$`, 'i'),
  });
  const bar = page.getByRole('region', { name: 'Bulk edit' });
  await expect(cafe.getByRole('table').locator('tbody tr')).toHaveCount(2);
  await page.waitForLoadState('networkidle');
  await expect(bar).toBeHidden();
  await cafe.getByRole('button', { name: 'Select all 2' }).click();
  await expect(bar).toContainText('2 selected');
  await expect(cafe.getByRole('table').getByRole('checkbox', { checked: true })).toHaveCount(3);
  await bar.getByRole('button', { name: 'Category' }).click();
  await chooseInDock(bar, categoryName);
  await bar.getByRole('button', { name: 'Apply to 2 Transactions' }).click();
  await expect(bar.getByRole('status')).toHaveText(`Set ${categoryName}: 2 Transactions changed.`);
  await expect(page.getByText('This group has no Unclassified Transactions left.')).toBeVisible();

  // Both are classified and their Category is locked
  await page.goto('/transactions');
  const search = page.getByRole('form', { name: 'Search Transactions' });
  await search.getByLabel('Search').fill(`rose ${suffix}`);
  await search.getByRole('button', { name: 'Search' }).click();
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: categoryName })).toHaveCount(2);
  await openTransaction(page, rows.first());
  await expect(page.getByRole('list', { name: 'Locked fields' }).getByRole('listitem')).toHaveText([
    /Category/,
  ]);

  // Selected rows: Add Tag keeps them Unclassified, and keeps the Tags they have
  await page.goto(`/unclassified?group=${encodeURIComponent(`kiosk ${suffix}`)}`);
  const kiosk = page.getByRole('article', { name: `Group Kiosk ${suffix}` });
  const kioskRows = kiosk.getByRole('table').locator('tbody tr');
  await expect(kioskRows).toHaveCount(3);
  await page.waitForLoadState('networkidle');
  const tick = (n: number) => kioskRows.nth(n).getByRole('checkbox');
  const header = kiosk.getByRole('checkbox', { name: 'Select every Transaction shown' });

  await tick(0).check();
  await expect(bar).toContainText('1 selected');
  await bar.getByRole('button', { name: 'Tags' }).click();
  await bar.getByLabel('Find or create a Tag').fill(snacks);
  await bar.getByRole('button', { name: `Add new Tag #${snacks}` }).click();
  await expect(bar.getByRole('status')).toHaveText(`Added ${snacks}: 1 Transaction changed.`);
  await expect(tick(0)).not.toBeChecked();

  // A shift-click ticks the range from the last ticked row; the header shows it is partial
  await tick(0).check();
  await tick(2).click({ modifiers: ['Shift'] });
  await expect(bar).toContainText('3 selected');
  await expect(header).toBeChecked();
  await tick(2).uncheck();
  await expect(bar).toContainText('2 selected');
  await expect(header).toBeChecked({ indeterminate: true });
  await bar.getByRole('button', { name: 'Tags' }).click();
  await bar.getByLabel('Find or create a Tag').fill(treats);
  await bar.getByRole('button', { name: `Add new Tag #${treats}` }).click();
  await expect(bar.getByRole('status')).toHaveText(`Added ${treats}: 2 Transactions changed.`);
  await expect(kioskRows).toHaveCount(3);

  await kioskRows
    .first()
    .getByRole('link', { name: /^Open / })
    .click();
  await expect(page.getByRole('form', { name: 'Classification' }).getByLabel('Tags')).toHaveValue(
    `${snacks}, ${treats}`,
  );
});

/**
 * A group of two "Ordre <suffix>" debits, one of them split with a line that has neither a
 * Category nor a Transfer (linked, then unlinked), so it is still Unclassified.
 */
async function seedGroupWithSplitMember(suffix: number) {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Split bank ${suffix}` });
    const newAccount = (name: string) =>
      createAccount(ctx, {
        bankId: bank.id,
        kind: 'current',
        importFormat: null,
        name: `${name} ${suffix}`,
        currency: 'CHF',
        openingBalanceMinor: 0,
        openingDate: '2021-01-01',
      });
    const current = await newAccount('Split current');
    const savings = await newAccount('Split savings');
    const group = await createCategoryGroup(ctx, { name: `Home ${suffix}`, type: 'expense' });
    const rent = await createCategory(ctx, { groupId: group.id, name: `Rent ${suffix}` });
    const add = (accountId: string, amountMinor: number, description: string) =>
      createManualTransaction(ctx, {
        accountId,
        bookingDate: '2025-04-02',
        amountMinor,
        description,
      });

    const split = await add(current.id, -15_00, `Ordre ${suffix}`);
    await add(current.id, -20_00, `Ordre ${suffix}`);
    const credit = await add(savings.id, 10_00, `Credit ${suffix}`);
    const { splitLines } = await splitTransaction(ctx, split.id, [
      { amountMinor: -10_00, categoryId: rent.id },
      { amountMinor: -5_00, categoryId: rent.id },
    ]);
    const line = splitLines[0]!.id;
    await linkTransfer(ctx, { sides: [splitLineSide(line), transactionSide(credit.id)] });
    await unlinkTransfer(ctx, splitLineSide(line));
    return { rentName: rent.name };
  });
}

test('a group Category edit leaves a split member out and says so', async ({ page }) => {
  const suffix = Date.now();
  const { rentName } = await seedGroupWithSplitMember(suffix);

  await page.goto(`/unclassified?group=${encodeURIComponent(`ordre ${suffix}`)}`);
  const ordre = page.getByRole('article', { name: `Group Ordre ${suffix}` });
  const bar = page.getByRole('region', { name: 'Bulk edit' });
  await expect(ordre.getByRole('table').locator('tbody tr')).toHaveCount(2);
  await page.waitForLoadState('networkidle');
  await ordre.getByRole('button', { name: 'Select all 2' }).click();
  await bar.getByRole('button', { name: 'Category' }).click();
  await chooseInDock(bar, rentName);
  await bar.getByRole('button', { name: 'Apply to 2 Transactions' }).click();

  await expect(bar.getByRole('status')).toHaveText(
    `Set ${rentName}: 1 Transaction changed · 1 split or Transfer left out.`,
  );
  // The split member stays in the group: only its lines can take a Category.
  await expect(ordre.getByRole('table').locator('tbody tr')).toHaveCount(1);
});

/** Two groups of one-off debits, "Alpha <suffix>" (two) and "Beta <suffix>" (one). */
async function seedTwoGroups(suffix: number) {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Keys bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Keys account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Keys ${suffix}`, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: `Fuel ${suffix}` });
    for (const description of [`Alpha ${suffix}`, `Alpha ${suffix}`, `Beta ${suffix}`]) {
      await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: '2025-04-02',
        amountMinor: -10_00,
        description,
      });
    }
    return { categoryName: category.name };
  });
}

test('classifies a group from the keyboard, moves on, and undoes it', async ({ page }) => {
  const suffix = Date.now();
  const { categoryName } = await seedTwoGroups(suffix);
  const alpha = `alpha ${suffix}`;

  await page.goto(`/unclassified?group=${encodeURIComponent(alpha)}`);
  const article = page.getByRole('article', { name: `Group Alpha ${suffix}` });
  await expect(article.getByRole('table').locator('tbody tr')).toHaveCount(2);
  await page.waitForLoadState('networkidle');
  const bar = page.getByRole('region', { name: 'Bulk edit' });

  // c selects the whole group and focuses the Category picker
  await page.keyboard.press('c');
  await expect(bar).toContainText('2 selected');
  await expect(categorySearch(bar)).toBeFocused();
  await categorySearch(bar).fill(categoryName);
  await page.keyboard.press('Enter');

  // A whole group is asked about first, naming how many
  const question = bar.getByRole('alertdialog', { name: 'Confirm Bulk edit' });
  await expect(question).toContainText(`Set ${categoryName} on all 2 Transactions in this group?`);

  // Cmd/Ctrl+Enter applies to the count shown, then opens the next group
  await expect(bar.getByRole('button', { name: 'Apply to 2 Transactions' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(page).not.toHaveURL(new RegExp(`group=${encodeURIComponent(alpha)}`));
  await expect(
    page.getByRole('article', { name: new RegExp(`^Group (?!Alpha ${suffix})`) }),
  ).toBeVisible();
  const status = bar.getByRole('status');
  await expect(status).toHaveText(`Set ${categoryName}: 2 Transactions changed.`);

  // The report outlives the group change, and Undo puts the group back
  await bar.getByRole('button', { name: 'Undo' }).click();
  await expect(status).toHaveText('Undone: 2 Transactions put back.');
  await expect(bar.getByRole('button', { name: 'Undo' })).toBeHidden();
  await page.goto(`/unclassified?group=${encodeURIComponent(alpha)}`);
  await expect(article.getByRole('table').locator('tbody tr')).toHaveCount(2);
});

test('j and k move between the groups listed', async ({ page }) => {
  // Two groups at least, whatever else the shared E2E database holds.
  await seedTwoGroups(Date.now());

  await page.goto('/unclassified');
  await page.waitForLoadState('networkidle');
  const links = page.getByRole('navigation', { name: 'Unclassified groups' }).getByRole('link');
  const [first, second] = [links.nth(0), links.nth(1)];
  const secondHref = (await second.getAttribute('href'))!;

  await page.keyboard.press('j');
  await expect(page).toHaveURL(secondHref);
  await expect(second).toHaveAttribute('aria-current', 'true');
  await page.keyboard.press('k');
  await expect(page).toHaveURL(/\/unclassified\?group=/);
  await expect(first).toHaveAttribute('aria-current', 'true');
});

test('the target badge is a status', async ({ page }) => {
  await page.goto('/unclassified');
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: /^(Target met|Above target · classify the largest groups first)$/ }),
  ).toBeVisible();
});

test('selecting moves no row, and the dock leaves the last one and the next group in reach', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedTwoGroups(suffix);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/unclassified?group=${encodeURIComponent(`alpha ${suffix}`)}`);
  const article = page.getByRole('article', { name: `Group Alpha ${suffix}` });
  const last = article.getByRole('table').locator('tbody tr').last();
  await page.waitForLoadState('networkidle');
  await last.scrollIntoViewIfNeeded();
  const before = (await last.boundingBox())!;

  await last.getByRole('checkbox').check();
  const dock = page.getByRole('region', { name: 'Bulk edit' });
  await expect(dock).toContainText('1 selected');
  await expect(dock).toContainText('CHF -10.00');
  expect((await last.boundingBox())!.y).toBe(before.y);

  // At the page's foot the last row stands clear of the dock
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const row = (await last.boundingBox())!;
  const clear = (await dock.getByRole('button', { name: 'Clear selection' }).boundingBox())!;
  expect(row.y + row.height).toBeLessThanOrEqual(clear.y);

  // Ticking the rest makes it the whole group, whose question offers the next one, on the screen
  await article.getByRole('table').locator('tbody tr').first().getByRole('checkbox').check();
  await dock.getByRole('button', { name: 'Payee' }).click();
  await dock.getByLabel('Find or create a Payee').fill(`Alpha payee ${suffix}`);
  await page.keyboard.press('Enter');
  await expect(dock.getByRole('button', { name: 'Apply and go to next group' })).toBeInViewport({
    ratio: 1,
  });
  await dock.getByRole('button', { name: 'Cancel' }).click();
  await expect(dock).toContainText('2 selected');
});
