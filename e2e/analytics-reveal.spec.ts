import { expect, test, type Page } from '@playwright/test';
import { whileTableLocked } from './support/table-lock';
import { WIDE } from './support/transactions';
import {
  viewTransitionMotionDuring,
  viewTransitionMotionDuringLoad,
} from './support/view-transitions';

/*
 * Analytics' sections fade in as their figures arrive after the page (ADR-0012); the rest of the
 * page does not move, and a new Period's figures replace the old ones in place. A full load
 * streams the sections after the page, so it is where the fade shows here.
 */

/** From another page, opens Analytics through the sidebar: a client-side navigation. */
async function openAnalytics(page: Page): Promise<void> {
  await page
    .getByRole('complementary', { name: 'Sidebar' })
    .getByRole('link', { name: 'Analytics', exact: true })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible();
  // Every section has arrived: no placeholder is left.
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

/**
 * Loads Analytics with some of its sections sure to arrive after the page: Account balances waits
 * on the Real Estate values, which the app shell does not read, until the page has shown.
 */
async function loadWithLateSections(page: Page): Promise<void> {
  await whileTableLocked('valuation', async () => {
    await page.goto('/analytics', { waitUntil: 'commit' });
    // The page itself, not its skeleton, which has no Period control.
    await expect(page.getByRole('form', { name: 'Period' })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]').first()).toBeVisible();
  });
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

test('sections streamed after the page fade in, and nothing else moves', async ({ page }) => {
  await page.setViewportSize(WIDE);

  const motion = await viewTransitionMotionDuringLoad(page, async () => {
    await loadWithLateSections(page);
  });

  const fades = motion.filter((animation) =>
    animation.pseudoElement.startsWith('::view-transition-new('),
  );
  expect(fades.length).toBeGreaterThan(0);
  for (const animation of fades) expect(animation.duration).toBe(250);
  const names = motion.map((animation) => animation.pseudoElement);
  expect(names).not.toContain('::view-transition-old(root)');
  expect(names).not.toContain('::view-transition-new(root)');
  expect(names.filter((name) => name.startsWith('::view-transition-old('))).toEqual([]);
});

test('opening Analytics from another page moves nothing but a section arriving late', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await page.goto('/payees');

  const motion = await viewTransitionMotionDuring(page, () => openAnalytics(page));

  // A section that arrives with the page shows at once; one still loading after it fades in.
  for (const animation of motion) {
    expect(animation.pseudoElement).toMatch(/^::view-transition-new\((?!root\))/);
  }
});

test('choosing another Period replaces the figures in place, with no fade', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto('/payees');
  await openAnalytics(page);
  const url = page.url();

  const motion = await viewTransitionMotionDuring(page, async () => {
    await page
      .getByRole('form', { name: 'Period' })
      .locator('a:not([aria-current])')
      .first()
      .click();
    await expect(page).not.toHaveURL(url);
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  });

  expect(motion).toEqual([]);
});

test('under reduced motion, streamed sections appear without a fade', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(WIDE);

  const motion = await viewTransitionMotionDuringLoad(page, async () => {
    await loadWithLateSections(page);
  });

  expect(motion).toEqual([]);
});
