import { expect, test, type Page } from '@playwright/test';

/**
 * The toolbar and the skeletons (docs/design-system.md): the filter box stands in one place at one
 * width on every page that has one, and every page shows its header while it loads.
 */

const FILTERED = [
  { path: '/payees', label: 'Filter Payees' },
  { path: '/tags', label: 'Filter Tags' },
  { path: '/rules', label: 'Filter Rules' },
];
const TRANSACTIONS_SEARCH = 'Search';

async function boxOf(page: Page, path: string, label: string) {
  await page.goto(path);
  const field = page.getByRole('main').getByLabel(label, { exact: true });
  await expect(field, path).toBeVisible();
  const { x, y, width } = (await field.boundingBox())!;
  return { x: Math.round(x), y: Math.round(y), width: Math.round(width) };
}

for (const width of [1440, 390]) {
  test(`starts every filter box at the page's edge, at one width, ${width}px wide`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const search = await boxOf(page, '/transactions', TRANSACTIONS_SEARCH);

    for (const { path, label } of FILTERED) {
      const box = await boxOf(page, path, label);
      expect(box.x, path).toBe(search.x);
      expect(box.width, path).toBe(search.width);
    }
  });
}

test('filters each list as it is typed, keeping the filter in the URL', async ({ page }) => {
  for (const { path, label } of FILTERED) {
    await page.goto(path);
    await page.getByLabel(label).fill('zzz-none');

    await expect(page, path).toHaveURL(/q=zzz-none/);
    await expect(page.getByText(/^No (Payee|Tag|Rule)/), path).toBeVisible();

    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page, path).not.toHaveURL(/q=/);
  }
});

test('keeps a filter typed just before another choice of the toolbar', async ({ page }) => {
  await page.goto('/tags');
  await page.getByLabel('Filter Tags').fill('zzz-none');
  await page.getByRole('group', { name: 'Order Tags' }).getByRole('link', { name: 'A–Z' }).click();
  await expect(page).toHaveURL(/sort=name/);
  await expect(page).toHaveURL(/q=zzz-none/);

  await page.goto('/rules');
  await page.getByLabel('Filter Rules').fill('zzz-none');
  await page.getByRole('group', { name: 'Flow into' }).getByRole('link', { name: 'Payee' }).click();
  await expect(page).toHaveURL(/group=payee/);
  await expect(page).toHaveURL(/q=zzz-none/);
});

test('names a page in its skeleton the moment it is opened', async ({ page }) => {
  await page.goto('/settings');
  // Holds the page's data back, not what is prefetched with the link: the skeleton.
  await page.route(/\/banks\?/, async (route) => {
    if (route.request().headers()['next-router-prefetch']) return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return route.continue();
  });

  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('button', { name: /switch page$/i })
    .click();
  // The menu's links are prefetched as they show, their skeletons with them.
  await page.waitForLoadState('networkidle');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Banks', exact: true })
    .click();

  await expect(page.getByTestId('page-header-loading')).toContainText('Banks');
  await expect(page.getByTestId('page-header')).toContainText('Banks');
  await expect(page.getByTestId('page-header-loading')).toHaveCount(0);
});
