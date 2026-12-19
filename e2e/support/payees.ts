/** Payees page steps shared by the specs that need a Payee of their own. */
import { expect, type Locator, type Page } from '@playwright/test';

/** The Payees page's Add drawer for a Payee (`?add=payee`). */
export function addPayeeDrawer(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Add Payee' });
}

/** Opens /payees with the Add drawer and adds a Payee; the page then shows it. */
export async function addPayee(page: Page, name: string): Promise<void> {
  await page.goto('/payees?add=payee');
  const drawer = addPayeeDrawer(page);
  await drawer.getByLabel('Payee name').fill(name);
  await drawer.getByRole('button', { name: 'Add Payee' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('region', { name: `Payee ${name}` })).toBeVisible();
}
