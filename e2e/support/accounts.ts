/** Helpers for the Accounts page, a master / detail: the Account list and the detail pane. */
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

/** The Account's entry in the list on /accounts (its name, then its balance). */
export function accountListEntry(page: Page, name: string): Locator {
  return page.getByRole('navigation', { name: 'Account list' }).getByRole('link', { name });
}

/** The detail pane on /accounts while it shows this Account. */
export function accountDetail(page: Page, name: string): Locator {
  return page.getByRole('region', { name, exact: true });
}

/** On /accounts: selects the Account in the list, then opens its own page. */
export async function openAccountPage(page: Page, name: string): Promise<void> {
  await accountListEntry(page, name).click();
  await accountDetail(page, name).getByRole('link', { name: 'Open Account' }).click();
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

/** On the Manage tab: unfolds the Account's Settings (its form and Archive), folded by default. */
export async function openAccountSettings(page: Page): Promise<void> {
  await page.getByRole('heading', { name: 'Settings', level: 2 }).click();
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible();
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
