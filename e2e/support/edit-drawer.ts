import type { Locator, Page } from '@playwright/test';

/** The Edit drawer of an item: "Payee" for "Edit Payee". */
export const editDrawer = (page: Page, item: string): Locator =>
  page.getByRole('dialog', { name: `Edit ${item}`, exact: true });

/** Opens an item's Edit drawer from `scope`, where its Edit button stands. */
export async function openEditDrawer(
  page: Page,
  scope: Locator,
  item: string,
  button = `Edit ${item}`,
): Promise<Locator> {
  await scope.getByRole('link', { name: button, exact: true }).click();
  return editDrawer(page, item);
}

/** Opens the Merge menu of the Payee or Tag shown in `pane`. */
export async function openMergeMenu(pane: Locator): Promise<void> {
  await pane.locator('summary', { hasText: 'Merge' }).click();
}
