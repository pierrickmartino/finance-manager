import { expect, test, type Page } from '@playwright/test';
import {
  backToList,
  detailShown,
  importUbsAccount,
  listAccount,
  listShown,
  NARROW,
  openMoreFilters,
  openTransaction,
  WIDE,
} from './support/transactions';
import { viewTransitionMotionDuring } from './support/view-transitions';

test('searches imported Transactions and opens one with its bank fields and History', async ({
  page,
}) => {
  // The E2E database is shared by the whole run (other tests import the same file), so every
  // search below is narrowed to this test's own Account.
  const accountName = await importUbsAccount(page, 'Transactions');

  // The Account's Transactions, newest first
  await page.getByRole('navigation').getByRole('link', { name: 'Transactions' }).click();
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
  const search = await openMoreFilters(page);
  await search.getByLabel('Account', { exact: true }).selectOption({ label: accountName });
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('14 Transactions')).toBeVisible();
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(14);
  await expect(rows.first()).toContainText('31.10.2025');

  // Text ignores case and accents; amounts are typed in the user's number format
  await search.getByLabel('Search').fill('TELECOM exemple');
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('-64.90');
  // The first row is previewed beside the list until another is picked
  const preview = page.getByRole('complementary', { name: 'Transaction preview' });
  await expect(preview).toContainText('-64.90');

  await openMoreFilters(page);
  await search.getByLabel('Search').fill('');
  await search.getByLabel('Amount to').fill("-1'000.00");
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByText('2 Transactions')).toBeVisible();

  await openMoreFilters(page);
  await search.getByLabel('Amount to').fill('lots');
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Maximum amount must be an amount' }),
  ).toBeVisible();

  // Detail: bank fields read-only, the source Import, and the Transaction's History
  await openMoreFilters(page);
  await search.getByLabel('Amount to').fill('');
  await search.getByLabel('Search').fill('telecom');
  await search.getByRole('button', { name: 'Search' }).click();
  await openTransaction(page, rows.first());
  const fields = page.getByRole('definition');
  await expect(page.getByRole('heading', { name: 'From the bank' })).toBeVisible();
  // Two columns: what to do with it on the left, what is known about it on the right
  const edits = page.getByRole('complementary', { name: 'Classify and link' });
  await expect(edits.getByRole('heading', { name: 'Classification' })).toBeVisible();
  await expect(edits.getByRole('heading', { name: 'Transfer' })).toBeVisible();
  await expect(fields.filter({ hasText: 'CH2009000000087654321' })).toBeVisible();
  await expect(fields.filter({ hasText: '9930288TI0000107' })).toBeVisible();
  await expect(fields.filter({ hasText: 'Import of ubs-chf-2025-10.csv' })).toBeVisible();
  await expect(page.locator('dl[aria-label="Bank fields"]').getByRole('textbox')).toHaveCount(0);
  // The History is open at the foot of the page, no click needed
  const history = page.getByRole('list', { name: 'Transaction History' }).locator(':scope > li');
  await expect(history.filter({ hasText: 'amountMinor' })).toContainText('import');
  await expect(history.filter({ hasText: 'bankReference' })).toContainText('9930288TI0000107');

  // Too narrow for the preview: a row opens its Transaction straight away
  const detailUrl = page.url();
  await page.goBack();
  await page.setViewportSize(NARROW);
  await expect(preview).toBeHidden();
  await rows.first().getByRole('link').click();
  await expect(page).toHaveURL(detailUrl);
});

test.describe('opening a Transaction morphs it into its Transaction detail', () => {
  test('below xl, the tapped row expands into the detail and shrinks back', async ({ page }) => {
    const accountName = await importUbsAccount(page, 'Morph narrow');
    await page.setViewportSize(NARROW);
    const rows = await listAccount(page, accountName);

    const opening = await viewTransitionMotionDuring(page, async () => {
      await rows.nth(1).getByRole('link').click();
      await detailShown(page);
    });
    expect(opening.length).toBeGreaterThan(0);

    const back = await viewTransitionMotionDuring(page, async () => {
      await backToList(page);
      await listShown(rows);
    });
    expect(back.length).toBeGreaterThan(0);
  });

  test('at xl, "Open & classify" expands the preview into the detail and back; picking a row is instant', async ({
    page,
  }) => {
    const accountName = await importUbsAccount(page, 'Morph wide');
    await page.setViewportSize(WIDE);
    const rows = await listAccount(page, accountName);
    const preview = page.getByRole('complementary', { name: 'Transaction preview' });

    const picking = await viewTransitionMotionDuring(page, async () => {
      await rows.nth(1).getByRole('link').click();
      await expect(rows.nth(1).getByRole('link')).toHaveAttribute('aria-current', 'true');
    });
    expect(picking).toEqual([]);

    const opening = await viewTransitionMotionDuring(page, async () => {
      await preview.getByRole('link', { name: 'Open & classify' }).click();
      await detailShown(page);
    });
    expect(opening.length).toBeGreaterThan(0);

    const back = await viewTransitionMotionDuring(page, async () => {
      await backToList(page);
      await listShown(rows);
      await expect(preview).toBeVisible();
    });
    expect(back.length).toBeGreaterThan(0);
  });

  test('under reduced motion, opening and going back swap instantly at both widths', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const accountName = await importUbsAccount(page, 'Morph reduced');
    const preview = page.getByRole('complementary', { name: 'Transaction preview' });

    await page.setViewportSize(WIDE);
    const rows = await listAccount(page, accountName);
    const wide = await viewTransitionMotionDuring(page, async () => {
      await preview.getByRole('link', { name: 'Open & classify' }).click();
      await detailShown(page);
      await backToList(page);
      await listShown(rows);
    });
    expect(wide).toEqual([]);

    await page.setViewportSize(NARROW);
    await expect(preview).toBeHidden();
    const narrow = await viewTransitionMotionDuring(page, async () => {
      await rows.first().getByRole('link').click();
      await detailShown(page);
      await backToList(page);
      await listShown(rows);
    });
    expect(narrow).toEqual([]);
  });

  test('a Transaction is never named twice at once: at either width, or across xl', async ({
    page,
  }) => {
    test.skip(
      process.env.E2E_SERVER !== 'dev',
      'React reports two mounted <ViewTransition>s sharing a name only in development builds: run with `pnpm test:e2e:dev`',
    );
    const warnings = duplicateNameWarnings(page);
    const accountName = await importUbsAccount(page, 'Morph names');
    const preview = page.getByRole('complementary', { name: 'Transaction preview' });

    await page.setViewportSize(NARROW);
    const rows = await listAccount(page, accountName);
    await rows.nth(1).getByRole('link').click();
    await detailShown(page);
    await backToList(page);
    await listShown(rows);

    // Across xl the name moves from the row to the preview's header.
    await page.setViewportSize(WIDE);
    await expect(preview).toBeVisible();
    await rows.nth(2).getByRole('link').click();
    await expect(rows.nth(2).getByRole('link')).toHaveAttribute('aria-current', 'true');
    await preview.getByRole('link', { name: 'Open & classify' }).click();
    await detailShown(page);
    await backToList(page);
    await listShown(rows);
    await page.setViewportSize(NARROW);
    await expect(preview).toBeHidden();

    expect(warnings).toEqual([]);
  });
});

/**
 * Collects React's warning that two mounted `<ViewTransition>`s share a name. React prints it
 * only in development builds (`E2E_SERVER=dev`); a production build never reports one.
 */
function duplicateNameWarnings(page: Page): string[] {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('with the same name mounted at the same time')) {
      warnings.push(message.text());
    }
  });
  return warnings;
}

test('narrows the list with a date preset and widens it again by a filter chip', async ({
  page,
}) => {
  const accountName = await importUbsAccount(page, 'Toolbar');
  const rows = await listAccount(page, accountName);
  const search = page.getByRole('form', { name: 'Search Transactions' });

  // The active filter shows as a chip; "More filters" counts it
  await expect(search.getByRole('link', { name: `Remove filter ${accountName}` })).toBeVisible();
  await expect(search.getByText('More filters · 1')).toBeVisible();

  // A preset sets both dates and keeps the Account: the file is from October 2025, so a
  // span that ends today but starts this year holds none of it
  const dates = search.getByRole('group', { name: 'Dates' });
  await dates.getByRole('link', { name: 'This year' }).click();
  await expect(dates.getByRole('link', { name: 'This year' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(page).toHaveURL(/from=\d{4}-01-01&to=\d{4}-12-31/);
  await expect(search.getByText('More filters · 2')).toBeVisible();

  // All time drops the dates; the Account's chip still narrows to its 14
  await dates.getByRole('link', { name: 'All time' }).click();
  await expect(rows).toHaveCount(14);
  await expect(page).not.toHaveURL(/from=/);

  // Removing the Account's chip leaves no filter, so no chips row
  await search.getByRole('link', { name: `Remove filter ${accountName}` }).click();
  await expect(page).not.toHaveURL(/accountId=/);
  await expect(search.getByText('Filtered by')).toBeHidden();
});
