/** Tags page steps shared by the specs that need a Tag of their own. */
import { expect, type Locator, type Page } from '@playwright/test';

/** The Tags page's Add drawer. */
export function addTagDrawer(page: Page): Locator {
  return page.getByRole('dialog', { name: 'Add Tag' });
}

/** Adds a Tag through the Tags page's Add drawer; the page then shows it. */
export async function addTag(page: Page, name: string): Promise<void> {
  await page.goto('/tags?add=tag');
  const drawer = addTagDrawer(page);
  await drawer.getByLabel('Tag name').fill(name);
  await drawer.getByRole('button', { name: 'Add Tag' }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('region', { name: `Tag ${name}` })).toBeVisible();
}
