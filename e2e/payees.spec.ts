import path from 'node:path';
import { expect, test } from '@playwright/test';
import { addDays } from '../src/lib/dates';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { swissToday } from '../src/server/services/fx/dates';
import { createPayee } from '../src/server/services/payees';
import { editClassification } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { withServices } from './support/services';
import { addPayee } from './support/payees';
import { openMoreFilters, openTransaction } from './support/transactions';
import { openAccountPage, openNewAccountForm } from './support/accounts';

const UBS_OCTOBER = path.join(
  import.meta.dirname,
  '../test/fixtures/import/ubs/ubs-chf-2025-10.csv',
);

test('manages Payees as master / detail, with each Payee’s latest Transactions', async ({
  page,
}) => {
  // The E2E database is shared by the whole run: every name below is unique to this test.
  const suffix = Date.now().toString(36);
  const bankName = `Payees bank ${suffix}`;
  const accountName = `Payees account ${suffix}`;
  const telecom = `Telco ${suffix}`;
  const swisscom = `Swisscom ${suffix}`;
  const unused = `Unused ${suffix}`;
  page.on('dialog', (dialog) => dialog.accept());

  // An imported Transaction gets a new Payee from its detail view
  await page.goto('/banks?bank=new');
  await page.getByLabel('Bank name').fill(bankName);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: bankName })).toBeVisible();
  const accountForm = await openNewAccountForm(page);
  await accountForm.getByLabel('Bank').selectOption({ label: bankName });
  await accountForm.getByLabel('Account name').fill(accountName);
  await accountForm.getByLabel('Import format').selectOption({ label: 'UBS CSV' });
  await accountForm.getByRole('button', { name: 'Add Account' }).click();
  await openAccountPage(page, accountName);
  await page.getByLabel('Bank file (UBS CSV)').setInputFiles(UBS_OCTOBER);
  await page.getByRole('button', { name: 'Preview import' }).click();
  await page.getByRole('button', { name: 'Commit import (14 new)' }).click();
  await expect(page.getByRole('heading', { name: accountName })).toBeVisible();

  await page.goto('/transactions');
  const search = await openMoreFilters(page);
  await search.getByLabel('Account', { exact: true }).selectOption({ label: accountName });
  await search.getByLabel('Search').fill('telecom');
  await search.getByRole('button', { name: 'Search' }).click();
  await openTransaction(
    page,
    page.getByRole('table', { name: 'Transactions' }).locator('tbody tr').first(),
  );
  const classification = page.getByRole('form', { name: 'Classification' });
  await classification.getByLabel('Payee').fill(telecom);
  await classification.getByRole('button', { name: 'Save classification' }).click();
  await expect(page.getByRole('list', { name: 'Locked fields' })).toBeVisible();

  // The filter narrows the list; picking a Payee shows its latest Transactions
  await page.goto('/payees');
  const list = page.getByRole('navigation', { name: 'Payees' });
  await list.getByLabel('Filter Payees').fill(suffix);
  await list.getByLabel('Filter Payees').press('Enter');
  await expect(page).toHaveURL(/q=/);
  await expect(list.getByRole('link', { name: new RegExp(telecom) })).toBeVisible();
  await list.getByRole('link', { name: new RegExp(telecom) }).click();
  await expect(list.getByRole('link', { name: new RegExp(telecom) })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const telecomPane = page.getByRole('region', { name: `Payee ${telecom}` });
  await expect(
    telecomPane
      .getByRole('list', { name: `Recent Transactions of ${telecom}` })
      .getByRole('listitem'),
  ).toHaveCount(1);

  // A new Payee opens straight away; it has no Transactions yet
  await addPayee(page, swisscom);
  await expect(page).toHaveURL(/\?payee=/);
  await expect(page.getByRole('region', { name: `Payee ${swisscom}` })).toContainText('Unused');

  // Merging moves the Transactions and opens the Payee merged into
  await page.goto('/payees?q=' + suffix);
  await list.getByRole('link', { name: new RegExp(telecom) }).click();
  await telecomPane.getByText('Edit Payee', { exact: true }).click();
  await telecomPane.getByLabel(`Merge ${telecom} into`).selectOption({ label: swisscom });
  await telecomPane.getByRole('button', { name: 'Merge' }).click();
  const swisscomPane = page.getByRole('region', { name: `Payee ${swisscom}` });
  await expect(
    swisscomPane
      .getByRole('list', { name: `Recent Transactions of ${swisscom}` })
      .getByRole('listitem'),
  ).toHaveCount(1);
  await expect(list.getByRole('link', { name: new RegExp(telecom) })).toHaveCount(0);

  // Rename from the menu
  await swisscomPane.getByText('Edit Payee', { exact: true }).click();
  await swisscomPane.getByLabel(`Name of ${swisscom}`).fill(`${swisscom} AG`);
  await swisscomPane.getByRole('button', { name: 'Rename' }).click();
  await expect(page.getByRole('region', { name: `Payee ${swisscom} AG` })).toBeVisible();
  await page.keyboard.press('Escape');

  // Only an unused Payee can be deleted
  await addPayee(page, unused);
  const unusedPane = page.getByRole('region', { name: `Payee ${unused}` });
  await unusedPane.getByText('Edit Payee', { exact: true }).click();
  await unusedPane.getByRole('button', { name: 'Delete Payee' }).click();
  await expect(page.getByRole('region', { name: `Payee ${unused}` })).toHaveCount(0);
  await expect(list.getByRole('link', { name: new RegExp(unused) })).toHaveCount(0);
});

test('shows each Payee’s total over the last 12 months, and its Transaction count in the detail pane', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const netflix = `Netflix ${suffix}`;
  const idle = `Idle ${suffix}`;
  const today = swissToday();
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Totals bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Totals account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const payee = await createPayee(ctx, netflix);
    await createPayee(ctx, idle);
    // Two charges in the window, one refund in it, and one charge long before it.
    for (const [bookingDate, amountMinor] of [
      [today, -2099],
      [addDays(today, -60), -1899],
      [addDays(today, -59), 500],
      [addDays(today, -800), -1599],
    ] as const) {
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate,
        amountMinor,
        description: `NETFLIX.COM ${suffix} ${bookingDate}`,
      });
      await editClassification(ctx, transaction.id, { payeeId: payee.id });
    }
  });

  await page.goto(`/payees?q=${suffix}`);
  const list = page.getByRole('navigation', { name: 'Payees' });
  // -20.99 - 18.99 + 5.00: the charge before the window is left out.
  const netflixRow = list.getByRole('link', { name: new RegExp(netflix) });
  // The tile: its name, its Transactions in the window (3: the charge before it is left out) as
  // a bare count, then its total.
  await expect(netflixRow).toHaveText(new RegExp(`${netflix}\\s*3\\s*CHF -34\\.98$`));
  await expect(list.getByRole('link', { name: new RegExp(idle) })).toHaveText(
    new RegExp(`${idle}\\s*—\\s*No activity in 12 months$`),
  );

  // An active Payee's tile draws its months as a sparkline; a screen reader hears the count in
  // full and the months as text. An inactive one has none.
  await expect(netflixRow.locator('[data-sparkline]')).toBeVisible();
  await expect(netflixRow).toHaveAccessibleDescription(
    /^3 Transactions in 12 months\. By month: .* to date CHF -20\.99$/,
  );
  await expect(
    list.getByRole('link', { name: new RegExp(idle) }).locator('[data-sparkline]'),
  ).toHaveCount(0);

  await netflixRow.click();
  const pane = page.getByRole('region', { name: `Payee ${netflix}` });
  await expect(pane.getByText('CHF -34.98 · 3 Transactions in 12 months')).toBeVisible();
  // All its Transactions stay one link away, the one before the window included, though the
  // pane already lists every one of them
  await expect(pane.getByRole('link', { name: 'All 4 Transactions →' })).toHaveAttribute(
    'href',
    /^\/transactions\?payeeId=[^&]+$/,
  );

  // A bar per month of the window, each naming its month and amount; the current one "to date"
  const chart = pane.getByRole('figure', { name: `${netflix} by month` });
  await expect(chart.getByRole('link')).toHaveCount(13);
  const toDate = chart.getByRole('link', { name: /to date: CHF -20\.99$/ });
  await expect(toDate).toBeVisible();

  // The chart sits between the total line and Recent Transactions
  const order = await pane.evaluate((section) =>
    [...section.querySelectorAll('[data-pane-part]')].map((part) =>
      part.getAttribute('data-pane-part'),
    ),
  );
  expect(order).toEqual(['total', 'chart', 'recent']);

  // A month's bar opens the Transactions list filtered to the Payee and that month
  await toDate.click();
  await expect(page).toHaveURL(
    new RegExp(`/transactions\\?from=${today.slice(0, 8)}01&to=${today}&payeeId=`),
  );
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('-20.99');
});

test('orders the Payees by largest 12-month spend, keeping the order through filter and selection', async ({
  page,
}) => {
  const suffix = Date.now().toString(36);
  const names = {
    small: `Aaa small ${suffix}`,
    large: `Zzz large ${suffix}`,
    earner: `Bbb employer ${suffix}`,
  };
  const today = swissToday();
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Spend bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Spend account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    for (const [name, amountMinor] of [
      [names.small, -1000],
      [names.large, -90000],
      [names.earner, 500000],
    ] as const) {
      const payee = await createPayee(ctx, name);
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: addDays(today, -10),
        amountMinor,
        description: `${name} charge`,
      });
      await editClassification(ctx, transaction.id, { payeeId: payee.id });
    }
  });

  await page.goto(`/payees?q=${suffix}`);
  const list = page.getByRole('navigation', { name: 'Payees' });
  const rows = list.getByRole('listitem');
  // A-Z by default, under initial headings.
  await expect(rows).toHaveText([
    new RegExp(names.small),
    new RegExp(names.earner),
    new RegExp(names.large),
  ]);

  await list.getByRole('link', { name: 'Largest 12-month spend' }).click();
  await expect(page).toHaveURL(/sort=spend/);
  await expect(page).toHaveURL(/q=/);
  // The largest spender first, then the smaller one, then the earner; no initial headings.
  await expect(rows).toHaveText([
    new RegExp(names.large),
    new RegExp(names.small),
    new RegExp(names.earner),
  ]);
  await expect(list.getByRole('heading')).toHaveCount(0);

  // Selecting a Payee keeps the order and the filter.
  await list.getByRole('link', { name: new RegExp(names.small) }).click();
  await expect(page).toHaveURL(/payee=.*sort=spend/);
  await expect(page).toHaveURL(/q=/);

  // Clearing the filter keeps the order and the Payee.
  await list.getByRole('link', { name: 'Clear' }).click();
  await expect(page).not.toHaveURL(/q=/);
  await expect(page).toHaveURL(/payee=.*sort=spend/);

  // Filtering keeps the order.
  await list.getByLabel('Filter Payees').fill(suffix);
  await list.getByLabel('Filter Payees').press('Enter');
  await expect(page).toHaveURL(/q=/);
  await expect(page).toHaveURL(/sort=spend/);
  await expect(rows.first()).toHaveText(new RegExp(names.large));

  // A new Payee opens in the list as it stands: filtered and by spend.
  const added = `Ccc added ${suffix}`;
  await list.getByText('+ New Payee').click();
  const newPayee = page.getByRole('form', { name: 'New Payee' });
  await newPayee.getByLabel('Payee name').fill(added);
  await newPayee.getByRole('button', { name: 'Add Payee' }).click();
  const addedPane = page.getByRole('region', { name: `Payee ${added}` });
  await expect(addedPane).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`payee=.*&q=${suffix}&sort=spend`));

  // So does the Payee a merge opens.
  page.on('dialog', (dialog) => dialog.accept());
  await addedPane.getByText('Edit Payee', { exact: true }).click();
  await addedPane.getByLabel(`Merge ${added} into`).selectOption({ label: names.small });
  await addedPane.getByRole('button', { name: 'Merge' }).click();
  await expect(page.getByRole('region', { name: `Payee ${names.small}` })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`payee=.*&q=${suffix}&sort=spend`));
  await expect(rows.first()).toHaveText(new RegExp(names.large));

  // Back to A-Z.
  await list.getByRole('link', { name: 'A–Z' }).click();
  await expect(page).not.toHaveURL(/sort=/);
  await expect(rows.first()).toHaveText(new RegExp(names.small));
});

test('shows a Payee’s logo from its website, and its initials without one', async ({ page }) => {
  const name = `Streamflix ${Date.now().toString(36)}`;
  // The favicon service is stubbed, so the test never depends on Google being reachable.
  const favicons: string[] = [];
  await page.route('https://www.google.com/s2/favicons**', (route) => {
    favicons.push(route.request().url());
    return route.fulfill({ contentType: 'image/png', body: ONE_PIXEL_PNG });
  });
  await addPayee(page, name);
  const pane = page.getByRole('region', { name: `Payee ${name}` });
  await expect(pane.getByTestId('logo-monogram')).toHaveText('SM');

  // A website as typed is kept as its bare host name, and its favicon becomes the logo
  await pane.getByText('Edit Payee', { exact: true }).click();
  await pane
    .getByRole('textbox', { name: `Website of ${name}` })
    .fill('https://www.Netflix.com/ch-en/');
  await pane.getByRole('button', { name: 'Save website' }).click();
  await expect(pane.getByTestId('logo-monogram')).toHaveCount(0);
  await expect(pane.locator('img')).toHaveAttribute('src', /domain=netflix\.com/);
  const row = page.getByRole('navigation', { name: 'Payees' }).getByRole('link', { name });
  await expect(row.locator('img')).toHaveAttribute('src', /domain=netflix\.com/);
  await expect.poll(() => favicons.length).toBeGreaterThan(0);

  // The menu stays open; what is not a web address is refused
  await expect(pane.getByRole('textbox', { name: `Website of ${name}` })).toHaveValue(
    'netflix.com',
  );
  await pane.getByRole('textbox', { name: `Website of ${name}` }).fill('not a site');
  await pane.getByRole('button', { name: 'Save website' }).click();
  await expect(pane.getByText('Website must be a web address, like ubs.com')).toBeVisible();

  // Cleared, the initials come back
  await pane.getByRole('textbox', { name: `Website of ${name}` }).fill('');
  await pane.getByRole('button', { name: 'Save website' }).click();
  await expect(pane.getByTestId('logo-monogram')).toHaveText('SM');
});

/** A transparent 1×1 PNG: the stubbed favicon. */
const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
