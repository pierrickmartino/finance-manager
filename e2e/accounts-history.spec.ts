import { withServices } from './support/services';
import { createTag, renameTag } from '../src/server/services/tags';
import { expect, test, type Page } from '@playwright/test';
import {
  accountListEntry,
  chooseOption,
  openAccountManage,
  openAccountPage,
  openAccountSettings,
  openAddAccount,
} from './support/accounts';

async function createBank(page: Page, name: string): Promise<void> {
  await page.goto('/banks?add=bank');
  await page.getByLabel('Bank name').fill(name);
  await page.getByRole('button', { name: 'Add Bank' }).click();
  await expect(
    page.getByRole('main').getByRole('listitem').filter({ hasText: name }),
  ).toBeVisible();
}

function zurichDate(offsetDays: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(
    new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000),
  );
}

test('creates, edits and archives an Account, then finds each change in History', async ({
  page,
}) => {
  // The E2E database is shared by the whole run: use names no other test creates.
  const suffix = Date.now();
  const bankName = `BCGE ${suffix}`;
  const accountName = `Savings ${suffix}`;
  const renamed = `Joint savings ${suffix}`;
  await createBank(page, bankName);

  // Create
  const form = await openAddAccount(page);
  await chooseOption(form.getByLabel('Bank'), bankName);
  await form.getByLabel('Account name').fill(accountName);
  await chooseOption(form.getByLabel('Kind'), 'Savings');
  await chooseOption(form.getByLabel('Import format'), 'BCGE CAMT.053');
  await form.getByLabel('Opening balance').fill("1'234.50");
  await form.getByLabel('Opening date (optional)', { exact: true }).fill('2021-01-01');
  await form.getByRole('button', { name: 'Add Account' }).click();

  // The new Account is marked right away
  const entry = accountListEntry(page, accountName);
  await expect(entry).toContainText("CHF 1'234.50");
  await expect(entry).toHaveAttribute('aria-current', 'true');

  // A rejected edit keeps what was typed and explains why
  await openAccountManage(page, accountName);
  await expect(page.getByRole('heading', { name: accountName })).toBeVisible();
  await openAccountSettings(page);
  await page.getByLabel('Opening balance').fill('12x');
  await page.getByRole('button', { name: 'Save' }).click();
  // Beside the field, which takes the focus and reads it
  const openingBalance = page.getByLabel('Opening balance');
  await expect(openingBalance).toHaveAttribute('aria-invalid', 'true');
  await expect(openingBalance).toHaveAccessibleDescription(
    /Opening balance "12x" is not an amount/,
  );
  await expect(openingBalance).toBeFocused();
  await expect(openingBalance).toHaveValue('12x');

  // Edit
  await page.getByLabel('Opening balance').fill("1'234.50");
  await page.getByLabel('Account name').fill(renamed);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: renamed })).toBeVisible();

  // Archive
  const settings = await openAccountSettings(page);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Archive Account' }).click();
  await expect(page.getByText(/Archived on/)).toBeVisible();
  await expect(settings).toBeHidden();

  await page.goto('/accounts');
  await expect(accountListEntry(page, renamed)).toContainText('(archived)');

  // History, filtered to this Account
  await openAccountPage(page, renamed);
  await page.getByRole('link', { name: 'History of this Account' }).click();
  const entries = page.getByRole('table', { name: 'History entries' });
  const historyRows = entries.locator('tbody tr');
  await expect(historyRows.filter({ hasText: 'Archived' })).toHaveCount(1);
  await expect(historyRows.filter({ hasText: 'Import format' })).toContainText('BCGE CAMT.053');
  await expect(historyRows.filter({ hasText: 'Opening balance' })).toContainText("CHF 1'234.50");
  // Every row is this Account: creation fields, the rename and the archive.
  await expect(page.getByText(`Only Account ${renamed}`)).toBeVisible();
  await expect(historyRows.filter({ hasNotText: 'Account' })).toHaveCount(0);

  // Filter by the Batch of the rename: only that change
  await historyRows
    .filter({ has: page.getByRole('cell', { name: accountName, exact: true }) })
    .getByRole('link', { name: '1 change', exact: true })
    .click();
  await expect(page).toHaveURL(/batchId=/);
  await expect(historyRows).toHaveCount(1);
  await expect(historyRows.first()).toContainText(accountName);
  await expect(historyRows.first()).toContainText(renamed);

  // Filter by actor and by date through the form
  await historyRows.first().getByRole('link', { name: 'Account', exact: true }).click();
  await expect(page).toHaveURL(/entityId=/);
  const filters = page.getByRole('form', { name: 'Filter History' });
  await chooseOption(filters.getByLabel('Made by'), 'Rule');
  await filters.getByRole('button', { name: 'Filter' }).click();
  await expect(page.getByText('No History entries match.')).toBeVisible();

  await chooseOption(filters.getByLabel('Made by'), 'Manual edit');
  await filters.getByLabel('From', { exact: true }).fill(zurichDate(1));
  await filters.getByRole('button', { name: 'Filter' }).click();
  await expect(page.getByText('No History entries match.')).toBeVisible();

  await filters.getByLabel('From', { exact: true }).fill(zurichDate(0));
  await filters.getByLabel('To', { exact: true }).fill(zurichDate(0));
  await filters.getByRole('button', { name: 'Filter' }).click();
  await expect(historyRows.filter({ hasText: 'Archived' })).toHaveCount(1);
  await expect(page).toHaveURL(/actorType=manual/);
});

test('an unreadable opening date is refused, never saved as no date', async ({ page }) => {
  const suffix = Date.now();
  const bankName = `Cler ${suffix}`;
  await createBank(page, bankName);
  const form = await openAddAccount(page);
  await chooseOption(form.getByLabel('Bank'), bankName);
  await form.getByLabel('Account name').fill(`Typo ${suffix}`);
  await chooseOption(form.getByLabel('Kind'), 'Savings');
  await form.getByLabel('Opening balance').fill('0');
  await form.getByLabel('Opening date (optional)', { exact: true }).fill('31.13.2021');
  await form.getByRole('button', { name: 'Add Account' }).click();

  // The drawer stays open on the mistake rather than creating an Account with no opening date
  await expect(form).toBeVisible();
  await expect(form).toContainText('Opening date must be a date');
  await expect(accountListEntry(page, `Typo ${suffix}`)).toHaveCount(0);
});

test('a date picked on the calendar counts as an unsaved change', async ({ page }) => {
  const form = await openAddAccount(page);
  await form.getByRole('button', { name: /on a calendar$/ }).click();
  const calendar = page.getByRole('dialog', { name: /on a calendar$/ });
  await calendar.locator('[role="gridcell"]:not([data-outside]) button').first().click();
  await expect(calendar).toBeHidden();

  const asked: string[] = [];
  page.once('dialog', (dialog) => {
    asked.push(dialog.message());
    return dialog.dismiss();
  });
  await form.getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(() => asked).toEqual(['Discard unsaved changes?']);
  await expect(form).toBeVisible();
});

test('History is read by page, each change naming its item, which opens', async ({ page }) => {
  const suffix = Date.now();
  const names = Array.from({ length: 60 }, (_, n) => `Tag ${suffix} ${String(n).padStart(2, '0')}`);
  await withServices(async (ctx) => {
    for (const name of names) await createTag(ctx, name);
  });
  const rows = page.getByRole('table', { name: 'History entries' }).locator('tbody tr');

  await page.goto('/history?entityType=tag');
  await expect(rows).toHaveCount(50);
  await expect(rows.first()).toContainText(names[59]!);
  const pages = page.getByRole('navigation', { name: 'Pages' });
  await pages.getByRole('link', { name: 'Page 2', exact: true }).click();
  await expect(page).toHaveURL(/\/history\?entityType=tag&page=2$/);
  await expect(rows.first()).toContainText(names[9]!);

  await rows.first().getByRole('link', { name: names[9]! }).click();
  await expect(page.getByRole('region', { name: `Tag ${names[9]}` })).toBeVisible();
});

test('on a phone a change stands under its item, on the page’s width', async ({ page }) => {
  const name = `Phone tag ${Date.now()}`;
  await withServices(async (ctx) => {
    const tag = await createTag(ctx, name);
    await renameTag(ctx, tag.id, `${name} renamed`);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/history?entityType=tag');

  const row = page.getByRole('table', { name: 'History entries' }).locator('tbody tr').first();
  await expect(row).toContainText(`Name ${name} → ${name} renamed`);
  await expect(row).toContainText('Manual edit');
  const overflow = await row.evaluate((element) => {
    const box = element.closest('table')!.parentElement!;
    return box.scrollWidth - box.clientWidth;
  });
  expect(overflow).toBe(0);
});
