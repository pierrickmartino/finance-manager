/** Payees page steps shared by the specs that need a Payee of their own. */
import { expect, type Locator, type Page } from '@playwright/test';
import { addDrawer, addInDrawer } from './add-drawer';

/** The Payees page's Add drawer for a Payee (`?add=payee`). */
export function addPayeeDrawer(page: Page): Locator {
  return addDrawer(page, 'Payee');
}

/** Opens /payees with the Add drawer and adds a Payee; the page then shows it. */
export async function addPayee(page: Page, name: string): Promise<void> {
  await addInDrawer(page, '/payees?add=payee', 'Payee', { 'Payee name': name });
  await expect(page.getByRole('region', { name: `Payee ${name}` })).toBeVisible();
}
