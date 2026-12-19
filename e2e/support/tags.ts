/** Tags page steps shared by the specs that need a Tag of their own. */
import { expect, type Locator, type Page } from '@playwright/test';
import { addDrawer, addInDrawer } from './add-drawer';

/** The Tags page's Add drawer. */
export function addTagDrawer(page: Page): Locator {
  return addDrawer(page, 'Tag');
}

/** Adds a Tag through the Tags page's Add drawer; the page then shows it. */
export async function addTag(page: Page, name: string): Promise<void> {
  await addInDrawer(page, '/tags?add=tag', 'Tag', { 'Tag name': name });
  await expect(page.getByRole('region', { name: `Tag ${name}` })).toBeVisible();
}
