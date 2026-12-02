import path from 'node:path';
import { expect, test } from '@playwright/test';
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
  await expect(telecomPane.getByRole('link', { name: '1 Transaction' })).toBeVisible();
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
  await expect(swisscomPane.getByRole('link', { name: '1 Transaction' })).toBeVisible();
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
