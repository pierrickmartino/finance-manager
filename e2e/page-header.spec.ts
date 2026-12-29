import { expect, test, type Page } from '@playwright/test';
import { seedUbsAccount } from './support/transactions';

/**
 * The page header (docs/design-system.md, The page header): one component heads every page, so
 * the title stands at one height, the Period and the main action in one order, and no page
 * scrolls sideways on a phone.
 */

const PAGES = [
  '/analytics',
  '/analytics/categories',
  '/financial-health',
  '/accounts',
  '/accounts/pension',
  '/banks',
  '/mortgages',
  '/tax',
  '/transactions',
  '/unclassified',
  '/categories',
  '/payees',
  '/tags',
  '/rules',
  '/rules/apply',
  '/recurring-payments',
  '/history',
  '/settings',
  '/no-such-page',
];

const pageHeader = (page: Page) => page.getByTestId('page-header');

async function titleTop(page: Page): Promise<number> {
  const box = await pageHeader(page).getByRole('heading', { level: 1 }).boundingBox();
  return Math.round(box!.y);
}

async function pageWidth(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth);
}

/** An Account with an Import, its page and that Import's. */
async function seedAccountPages(page: Page): Promise<string[]> {
  const { id } = await seedUbsAccount('Page header');
  await page.goto(`/accounts/${id}?tab=manage`);
  const importHref = await page
    .getByRole('table', { name: 'Imports' })
    .getByRole('link')
    .first()
    .getAttribute('href');
  return [`/accounts/${id}`, `/accounts/${id}?tab=manage`, importHref!];
}

for (const width of [1440, 390]) {
  test(`heads every page the same way at ${width}px, none scrolling sideways`, async ({ page }) => {
    test.slow();
    const paths = [...PAGES, ...(await seedAccountPages(page))];
    await page.setViewportSize({ width, height: 900 });

    await page.goto('/analytics');
    const top = await titleTop(page);
    for (const path of paths) {
      await page.goto(path);
      await expect(pageHeader(page), path).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 }), path).toHaveCount(1);
      expect.soft(await titleTop(page), `${path}: the title's height`).toBe(top);
      expect.soft(await pageWidth(page), `${path}: its width`).toBeLessThanOrEqual(width);
    }
  });
}

test('the Period stands in the header, left of the main action, its dates beside the title', async ({
  page,
}) => {
  const [account, manage] = await seedAccountPages(page);
  for (const path of [account!, '/categories', '/payees', '/tags']) {
    await page.goto(path);
    const header = pageHeader(page);
    const period = (await header.getByRole('form', { name: /Period$/ }).boundingBox())!;
    const add = (await header.locator('a, button').filter({ hasText: /^Add/ }).boundingBox())!;
    expect(period.x + period.width, path).toBeLessThanOrEqual(add.x);
    expect(Math.abs(period.y - add.y), `${path}: one row`).toBeLessThan(8);
    await expect(header, path).toContainText(/\d{2}\.\d{2}\.\d{4} – \d{2}\.\d{2}\.\d{4}/);
  }

  // Only the Ledger is read over a Period.
  await page.goto(manage!);
  await expect(pageHeader(page).getByRole('form', { name: 'Ledger Period' })).toHaveCount(0);
});
