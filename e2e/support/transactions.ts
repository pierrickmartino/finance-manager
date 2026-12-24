/** Transactions list steps shared by the specs that open a Transaction from the list. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { breakpointPx } from '../../src/lib/breakpoints';
import { createAccount } from '../../src/server/services/accounts';
import { createBank } from '../../src/server/services/banks';
import { commitImport, previewImport } from '../../src/server/services/imports';
import { chooseOption } from './accounts';
import { withServices } from './services';

const UBS_OCTOBER = path.join(
  import.meta.dirname,
  '../../test/fixtures/import/ubs/ubs-chf-2025-10.csv',
);

/** A wide screen (Tailwind's `xl`): the Transaction drawer leaves the list in view beside it. */
export const WIDE = { width: breakpointPx('xl'), height: 800 };
/** A narrower screen (Tailwind's `lg`). */
export const NARROW = { width: breakpointPx('lg'), height: 768 };
/** A phone: the Transaction drawer takes the whole width. */
export const PHONE = { width: 390, height: 844 };

/** The Transaction drawer (ADR-0024), over the Transactions list or an Account's open tile. */
export function transactionDrawer(page: Page): Locator {
  return page.locator('dialog[open]:not([data-open-tile])');
}

/**
 * Opens a Transaction from a row of the list in the Transaction drawer, and waits for its
 * content. Returns the drawer.
 */
export async function openTransaction(page: Page, row: Locator): Promise<Locator> {
  await row.getByRole('link').first().click();
  const drawer = transactionDrawer(page);
  await expect(drawer.getByRole('heading', { name: 'Classification' })).toBeVisible();
  await expect(row.getByRole('link').first()).toHaveAttribute('aria-current', 'true');
  return drawer;
}

/** Opens a Transaction from a row of the list on its own page, through the drawer's "Full page". */
export async function openFullPage(page: Page, row: Locator): Promise<void> {
  const drawer = await openTransaction(page, row);
  await drawer.getByRole('link', { name: 'Full page' }).click();
  // A Manual transaction's page has no bank fields: wait for its Classification instead
  await expect(page).toHaveURL(/\/transactions\/[^/?]+(\?|$)/);
  await expect(page.getByRole('heading', { name: 'Classification' })).toBeVisible();
}

/**
 * Holds a Transaction detail's content back by `ms`, as a slow server would, so a navigation to
 * one always shows its loading skeleton first. Prefetches (which bring the skeleton) go through.
 */
export async function slowTransactionDetails(page: Page, ms: number): Promise<void> {
  await page.route(/\/transactions\/[^/?]+(\?|$)/, async (route) => {
    const isPrefetch = (await route.request().headerValue('next-router-prefetch')) !== null;
    if (!isPrefetch) await new Promise((resolve) => setTimeout(resolve, ms));
    await route.fallback();
  });
}

/**
 * A Bank and an Account named after `label`, with the UBS file's 14 Transactions imported into
 * it. Seeded, as only what is done with them is under test (`import.spec.ts` imports the same
 * file through the pages). Leaves the page where it is.
 */
export async function seedUbsAccount(label: string): Promise<{ id: string; name: string }> {
  const suffix = Date.now();
  const name = `${label} account ${suffix}`;
  const content = await readFile(UBS_OCTOBER);
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `${label} bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      name,
      currency: 'CHF',
      kind: 'current',
      importFormat: 'ubs_csv',
      openingBalanceMinor: 0,
    });
    const preview = await previewImport(ctx, {
      accountId: account.id,
      fileName: path.basename(UBS_OCTOBER),
      content,
    });
    await commitImport(ctx, { previewId: preview.id });
    return { id: account.id, name };
  });
}

/**
 * The Transactions search form with its "More filters" panel open, so every filter can be
 * set. Searching reloads the page, which closes the panel again.
 */
export async function openMoreFilters(page: Page): Promise<Locator> {
  const search = page.getByRole('form', { name: 'Search Transactions' });
  await search.getByText(/^More filters/).click();
  await expect(search.getByLabel('Account', { exact: true })).toBeVisible();
  return search;
}

/** Lists the Account's 14 Transactions, newest first, and returns their rows. */
export async function listAccount(page: Page, accountName: string): Promise<Locator> {
  await page.goto('/transactions');
  const search = await openMoreFilters(page);
  await chooseOption(search.getByLabel('Account', { exact: true }), accountName);
  await search.getByRole('button', { name: 'Search' }).click();
  const rows = page.getByRole('table', { name: 'Transactions' }).locator('tbody tr');
  await expect(rows).toHaveCount(14);
  // The search reloads the page, and a row only morphs once the page has hydrated and knows
  // its width; a click before then just opens the Transaction.
  await page.waitForLoadState('networkidle');
  return rows;
}

/** The Transaction detail has loaded: its content, not only its skeleton. */
export async function detailShown(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/transactions\/[^/?]+(\?|$)/);
  await expect(page.getByRole('heading', { name: 'From the bank' })).toBeVisible();
}

/**
 * "← Transactions" on the Transaction detail. The morph back runs on this link, not on the
 * browser's back button: React runs history traversals synchronously, without a view transition.
 */
export async function backToList(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Back to Transactions' }).click();
}

/** Back on the Transactions list the Transaction was opened from (still this Account's), with its rows. */
export async function listShown(rows: Locator): Promise<void> {
  await expect(rows.page()).toHaveURL(/\/transactions\?/);
  await expect(rows).toHaveCount(14);
}

/**
 * Picks a Category in a Classification form: its field opens the searchable picker, where the
 * Category's own option sets it.
 */
/** Picks a Category in a Category field (a Split line's, Bulk edit's): it opens the searchable list. */
export async function pickCategory(field: Locator, categoryName: string): Promise<void> {
  await field.click();
  await field
    .page()
    .getByRole('dialog', { name: 'Choose a Category' })
    .getByRole('option', { name: categoryName, exact: true })
    .click();
  await expect(field).toHaveText(categoryName);
}

export async function chooseCategory(form: Locator, categoryName: string): Promise<void> {
  await form.getByLabel(/^Category/).click();
  await form
    .getByRole('dialog', { name: 'Choose a Category' })
    .getByRole('option', { name: categoryName, exact: true })
    .click();
}
