/** Tags page steps shared by the specs that need a Tag of their own. */
import { expect, type Locator, type Page } from '@playwright/test';
import { addDrawer, addInDrawer } from './add-drawer';

/** The Tags page's Add drawer. */
export function addTagDrawer(page: Page): Locator {
  return addDrawer(page, 'Tag');
}

/** The Tags page's timeline, a lane per Tag. */
export function tagLanes(page: Page): Locator {
  return page.getByRole('list', { name: 'Tags', exact: true });
}

/** A Tag's lane, the link that opens and closes it: not the links its open detail holds. */
export function tagLane(page: Page, name: string): Locator {
  return tagLanes(page).getByRole('heading', { level: 2 }).getByRole('link', { name });
}

/** The amount a Tag's lane shows. */
export function tagLaneRow(page: Page, name: string): Locator {
  return tagLanes(page).locator('[data-lane-row]').filter({ hasText: name });
}

/** Adds a Tag through the Tags page's Add drawer; the page then shows it. */
export async function addTag(page: Page, name: string): Promise<void> {
  await addInDrawer(page, '/tags?add=tag', 'Tag', { 'Tag name': name });
  await expect(page.getByRole('region', { name: `Tag ${name}` })).toBeVisible();
}
