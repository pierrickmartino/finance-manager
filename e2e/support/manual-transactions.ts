/** Helpers for adding Manual transactions and Balance snapshots through the Add drawer. */
import { expect, type Locator, type Page } from '@playwright/test';

/** What an Account page's Add button offers. */
export type AccountAddItem = 'Manual transaction' | 'Balance snapshot';

/** The open Add drawer for this item. */
export function addDrawer(page: Page, item: AccountAddItem): Locator {
  return page.getByRole('dialog', { name: `Add ${item}` });
}

/** On an Account page: opens its Add menu, picks the item and returns its Add drawer. */
export async function openAccountAdd(page: Page, item: AccountAddItem): Promise<Locator> {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('menuitem', { name: `Add ${item}`, exact: true }).click();
  const drawer = addDrawer(page, item);
  await expect(drawer).toBeVisible();
  return drawer;
}

export interface ManualTransactionEntry {
  date: string;
  amount: string;
  description: string;
  counterparty?: string;
}

/** Fills the Manual transaction drawer's fields (its Account aside). */
export async function fillManualTransaction(
  drawer: Locator,
  { date, amount, description, counterparty }: ManualTransactionEntry,
): Promise<void> {
  await drawer.getByLabel('Date', { exact: true }).fill(date);
  await drawer.getByLabel(/^Amount/).fill(amount);
  await drawer.getByLabel('Description').fill(description);
  if (counterparty !== undefined) await drawer.getByLabel('Counterparty').fill(counterparty);
}

/**
 * On an Account page: adds a Manual transaction to it from the Add drawer, and waits for the
 * drawer to close on it.
 */
export async function addManualTransaction(
  page: Page,
  entry: ManualTransactionEntry,
): Promise<void> {
  const drawer = await openAccountAdd(page, 'Manual transaction');
  await fillManualTransaction(drawer, entry);
  await drawer.getByRole('button', { name: 'Add Manual transaction' }).click();
  await expect(drawer).toHaveCount(0);
  await expect(
    page.getByRole('status').filter({ hasText: `Manual transaction ${entry.description} added.` }),
  ).toHaveCount(1);
}
