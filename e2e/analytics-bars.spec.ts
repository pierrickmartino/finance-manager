import { expect, test, type Page } from '@playwright/test';
import { formatPeriod } from '../src/lib/format';
import { CURRENT_MONTH, region, seedOldPurchase, seedSalary } from './support/analytics';

/**
 * The bars of Analytics from the keyboard and on a touch screen: Net cash flow's trend bars and
 * the Income and expense per interval pairs. Hover and phone width are analytics.spec.ts.
 */

async function openAnalytics(page: Page): Promise<void> {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  await page.goto('/analytics');
}

const netCashFlow = (page: Page) => region(page, 'Net cash flow');
const runningBar = (page: Page) =>
  netCashFlow(page).getByRole('link', {
    name: new RegExp(`^${formatPeriod(CURRENT_MONTH)} to date: `),
  });
const plate = (page: Page) => netCashFlow(page).getByTestId('trend-bar-plate');

test('focusing a Net cash flow bar from the keyboard shows its plate, and Enter opens its Drill-down', async ({
  page,
}) => {
  await openAnalytics(page);
  await expect(runningBar(page)).toBeVisible();
  await expect(plate(page)).toHaveCount(0);

  await runningBar(page).focus();
  await expect(plate(page).locator('p').first()).toHaveText(/ to date$/);

  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test("a Net cash flow bar's first tap shows its plate, the second opens its Drill-down", async ({
    page,
  }) => {
    await openAnalytics(page);
    await expect(runningBar(page)).toBeVisible();

    await runningBar(page).tap();
    await expect(plate(page).locator('p').first()).toHaveText(/ to date$/);
    await expect(page).toHaveURL(/\/analytics$/);

    await runningBar(page).tap();
    await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  });

  test("an Income and expense pair's first tap shows its figures, the second opens the bar", async ({
    page,
  }) => {
    await openAnalytics(page);
    const card = region(page, 'Income and expense per interval');
    const running = card.getByRole('link', {
      name: new RegExp(`^${formatPeriod(CURRENT_MONTH)} to date, Income: `),
    });
    await expect(running).toBeVisible();

    await running.tap();
    await expect(card.locator('figure dl')).toBeVisible();
    await expect(page).toHaveURL(/\/analytics$/);

    await running.tap();
    await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  });
});
