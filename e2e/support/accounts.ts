/** Helpers for the Accounts page: its timeline and the Account list under it. */
import { expect, type Locator, type Page } from '@playwright/test';

/** The Accounts page's Add button. */
export function addAccountButton(page: Page): Locator {
  return page.getByRole('link', { name: 'Add Account' });
}

/** The Add drawer creating an Account. */
export function addAccountDrawer(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Add Account' });
}

/** Opens /accounts with the Add drawer creating an Account, and returns the drawer. */
export async function openAddAccount(page: Page): Promise<Locator> {
  await page.goto('/accounts?add=account');
  const drawer = addAccountDrawer(page);
  await expect(drawer).toBeVisible();
  return drawer;
}

/** Picks an option of a choice field (a shadcn Select): opens it, then clicks the option. */
export async function chooseOption(field: Locator, option: string): Promise<void> {
  await field.click();
  await field.page().getByRole('option', { name: option, exact: true }).click();
  await expect(field).toHaveText(option);
}

/** Picks the one option of a choice field that contains `text` (a long description). */
export async function chooseOptionContaining(field: Locator, text: string): Promise<void> {
  await field.click();
  await field.page().getByRole('option').filter({ hasText: text }).click();
  await expect(field).toContainText(text);
}

/** The Account's entry in the list on /accounts, opening it: its name, its balance, its change. */
export function accountListEntry(page: Page, name: string): Locator {
  // Not the link beside it that imports a file into it.
  return page
    .getByRole('navigation', { name: 'Account list' })
    .locator('a[data-account-row]')
    .filter({ hasText: name });
}

/** The handle of the timeline on /accounts holding the date shown. */
export function playhead(page: Page): Locator {
  return page.getByRole('slider', { name: 'Balances at' });
}

/** The handle holding the date it is compared with. */
export function comparedHandle(page: Page): Locator {
  return page.getByRole('slider', { name: 'Compare from' });
}

/** On /accounts: opens the Account's own page from the list. */
export async function openAccountPage(page: Page, name: string): Promise<void> {
  await accountListEntry(page, name).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

/**
 * On /accounts: opens the Account's own page, then its Manage tab (Imports, Manual transactions,
 * Balance snapshots, settings); the page opens on its Ledger.
 */
export async function openAccountManage(page: Page, name: string): Promise<void> {
  await openAccountPage(page, name);
  await page
    .getByRole('navigation', { name: 'Account', exact: true })
    .getByRole('link', { name: 'Manage' })
    .click();
  await expect(page).toHaveURL(/\?tab=manage$/);
}

/** On an Account's page: opens its settings (its form and Archive) in the Edit drawer. */
export async function openAccountSettings(page: Page): Promise<Locator> {
  await page
    .getByTestId('page-header')
    .getByRole('link', { name: /^Edit / })
    .click();
  const drawer = page.getByRole('dialog', { name: 'Edit Account', exact: true });
  await expect(drawer.getByRole('button', { name: 'Save' })).toBeVisible();
  return drawer;
}

/** Opens a tile of the Account page's Ledger tab (ADR-0050) and returns its dialog. */
export async function openTile(page: Page, title: string): Promise<Locator> {
  await page
    .getByRole('main')
    .getByRole('region', { name: title, exact: true })
    .getByRole('link')
    .click();
  const tile = page.getByRole('dialog', { name: title, exact: true });
  await expect(tile).toBeVisible();
  return tile;
}
