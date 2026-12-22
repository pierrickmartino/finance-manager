/** Helpers for adding Manual transactions and Balance snapshots through the Add drawer. */
import { expect, type Locator, type Page } from '@playwright/test';
import { addDrawer as sharedAddDrawer, openAddFromMenu } from './add-drawer';

/** What an Account page's Add button offers. */
export type AccountAddItem = 'Manual transaction' | 'Balance snapshot';

/** The open Add drawer for this item. */
export function addDrawer(page: Page, item: AccountAddItem): Locator {
  return sharedAddDrawer(page, item);
}

/** On an Account page: opens its Add menu, picks the item and returns its Add drawer. */
export function openAccountAdd(page: Page, item: AccountAddItem): Promise<Locator> {
  return openAddFromMenu(page, item);
}

export interface ManualTransactionEntry {
  date: string;
  amount: string;
  description: string;
  counterparty?: string;
}

/**
 * Fills the Manual transaction drawer's fields (its Account aside). The amount is signed as it will
 * be booked: without a minus it is money in, which the drawer asks for (money out is its default).
 */
export async function fillManualTransaction(
  drawer: Locator,
  { date, amount, description, counterparty }: ManualTransactionEntry,
): Promise<void> {
  await drawer.getByLabel('Date', { exact: true }).fill(date);
  if (!amount.startsWith('-')) await drawer.getByText('Money in', { exact: true }).click();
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
