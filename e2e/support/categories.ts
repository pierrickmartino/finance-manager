/** Category page steps shared by the specs that need a Category of their own. */
import { expect, type Locator, type Page } from '@playwright/test';
import { chooseOption } from './accounts';

/**
 * Opens the Categories page's Add drawer for `item` ("Category" or "Category group") from the
 * Add button's menu, as a user does, and returns the drawer.
 */
export async function openAddDrawer(
  page: Page,
  item: 'Category' | 'Category group',
): Promise<Locator> {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('menuitem', { name: `Add ${item}`, exact: true }).click();
  const drawer = page.getByRole('dialog', { name: `Add ${item}` });
  await expect(drawer).toBeVisible();
  return drawer;
}

/** Adds a group from the Categories page; the page then shows it. */
export async function addCategoryGroup(page: Page, name: string, type: string): Promise<void> {
  const drawer = await openAddDrawer(page, 'Category group');
  await drawer.getByLabel('Group name').fill(name);
  await chooseOption(drawer.getByLabel('Type'), type);
  await drawer.getByRole('button', { name: 'Add Category group' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('region', { name: `Group ${name}` })).toBeVisible();
}

/** Adds a Category to a group from the Categories page; the page then shows that group. */
export async function addCategory(page: Page, groupName: string, name: string): Promise<void> {
  const drawer = await openAddDrawer(page, 'Category');
  await chooseOption(drawer.getByLabel('Category group'), groupName);
  await drawer.getByLabel('Category name').fill(name);
  await drawer.getByRole('button', { name: 'Add Category' }).click();
  await expect(drawer).toBeHidden();
  const group = page.getByRole('region', { name: `Group ${groupName}` });
  await expect(group.getByRole('listitem', { name, exact: true })).toBeVisible();
}

/** Opens /categories and adds a new Expense group with one Category in it. */
export async function addExpenseCategory(
  page: Page,
  groupName: string,
  categoryName: string,
): Promise<void> {
  await page.goto('/categories');
  await addCategoryGroup(page, groupName, 'Expense');
  await addCategory(page, groupName, categoryName);
}
