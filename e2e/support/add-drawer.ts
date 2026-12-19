/** Add drawer steps shared by the specs: opening it, as a user does, and adding through it. */
import { expect, type Locator, type Page } from '@playwright/test';

/** The Add drawer for `item`, a dialog named after what it creates: "Add <Item>". */
export function addDrawer(page: Page, item: string): Locator {
  return page.getByRole('dialog', { name: `Add ${item}` });
}

/**
 * On a page that adds several kinds of item: opens the Add button's menu, picks "Add <Item>" and
 * returns its open Add drawer.
 */
export async function openAddFromMenu(page: Page, item: string): Promise<Locator> {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('menuitem', { name: `Add ${item}`, exact: true }).click();
  const drawer = addDrawer(page, item);
  await expect(drawer).toBeVisible();
  return drawer;
}

/**
 * Opens `href`, a page with its Add drawer for `item` open (`?add=<kind>`), types each of
 * `fields` (by label), adds the item and waits for the drawer to close.
 */
export async function addInDrawer(
  page: Page,
  href: string,
  item: string,
  fields: Readonly<Record<string, string>>,
): Promise<void> {
  await page.goto(href);
  const drawer = addDrawer(page, item);
  for (const [label, value] of Object.entries(fields)) {
    await drawer.getByLabel(label).fill(value);
  }
  await drawer.getByRole('button', { name: `Add ${item}` }).click();
  await expect(drawer).toBeHidden();
}
