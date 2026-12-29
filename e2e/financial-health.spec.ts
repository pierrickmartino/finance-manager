import { expect, test, type Page } from '@playwright/test';
import {
  expectPeriod,
  pickPeriod,
  region,
  restoreTransactions,
  seedGrocery,
  seedSalary,
  setAsideTransactions,
} from './support/analytics';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { swissToday } from '../src/server/services/fx/dates';
import { hydrated } from './support/hydration';
import { withServices } from './support/services';
import { seedUbsAccount } from './support/transactions';

/**
 * Financial health (GLOSSARY, ADR-0062): its one Period control, its key indicators, and its
 * dimensions' tables, whose rows open in place and whose values open their data and lead back.
 * What each indicator says is tested at its service (src/server/services/financial-health).
 */

const NAME = 'Financial health';

/** An indicator's row in its dimension's table, by the button that opens it, Partial or not. */
const indicatorButton = (page: Page, dimension: string, name: string) =>
  region(page, dimension).getByRole('button', {
    name: new RegExp(`^${name} (Partial )?(Over|On|Last)`),
  });

/** An Account opened today with money on it, which Net worth gains all at once; its id. */
async function seedOpenedToday(name: string, openingBalanceMinor: number): Promise<string> {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Bank ${name}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'savings',
      importFormat: null,
      name,
      currency: 'CHF',
      openingBalanceMinor,
      openingDate: swissToday(),
    });
    return account.id;
  });
}

test('opens from the Pages menu right after Analytics, and reads the Period picked', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedGrocery(suffix);

  await page.goto('/analytics');
  await page.getByRole('button', { name: /, switch page$/ }).click();
  const overview = page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('list', { name: 'Overview' });
  await expect(overview.getByRole('link').nth(1)).toHaveText(NAME);
  await overview.getByRole('link', { name: NAME }).click();

  await expect(page).toHaveURL(/\/financial-health$/);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expectPeriod(page, 'rolling-12-months');
  const rate = region(page, 'Key indicators').getByRole('group', { name: 'Profit rate' });
  await expect(rate.getByRole('link').first()).toHaveText(/%$/);

  await pickPeriod(page, 'rolling-90-days');
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-90-days$/);
  await expectPeriod(page, 'rolling-90-days');
});

test('says when the URL names an unknown Period, and reads Last 12 months', async ({ page }) => {
  await page.goto('/financial-health?period=30d');

  await expect(page.getByText('Unknown Period “30d”: showing Last 12 months.')).toBeVisible();
  await expectPeriod(page, 'rolling-12-months');
});

test('a row opens by keyboard to how its indicator is worked out', async ({ page }) => {
  await seedSalary(Date.now());
  await page.goto('/financial-health?period=rolling-90-days');
  const button = indicatorButton(page, 'Profitability', 'Profit rate');
  await hydrated(button);
  await expect(button).toHaveAttribute('aria-expanded', 'false');

  await button.focus();
  await page.keyboard.press('Enter');

  await expect(button).toHaveAttribute('aria-expanded', 'true');
  const details = page.getByRole('group', { name: 'How Profit rate is worked out' });
  await expect(details.getByText('Profit ÷ Income')).toBeVisible();
  for (const part of ['Income', 'Formula', 'Dates', 'Data confidence', 'Limits']) {
    await expect(details.getByText(part, { exact: true })).toBeVisible();
  }

  await page.keyboard.press('Space');
  await expect(details).toHaveCount(0);
});

test('a Partial indicator says so while closed, and why with the way to fix it once open', async ({
  page,
}) => {
  await seedSalary(Date.now());
  const { id, name } = await seedUbsAccount('Partial');
  await page.goto('/financial-health?period=rolling-90-days');
  const button = indicatorButton(page, 'Profitability', 'Profit');
  await hydrated(button);
  await expect(button).toHaveAccessibleName(/^Profit Partial /);

  await button.click();

  const reason = page
    .getByRole('group', { name: 'How Profit is worked out' })
    .getByRole('paragraph')
    .filter({ hasText: `${name} is Stale: its data ends ` });
  await reason.getByRole('link', { name: 'Import a file' }).click();
  await expect(page).toHaveURL(new RegExp(`/accounts/${id}\\?tab=manage#import-file$`));
});

test('Liquidity says its Liquid assets are not necessarily available at once, and opens its Accounts', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto('/financial-health?period=rolling-90-days');
  const liquidity = region(page, 'Liquidity and resilience');

  await expect(
    liquidity.getByText(/^Liquid assets are not necessarily available at once/),
  ).toBeVisible();
  await expect(
    region(page, 'Key indicators').getByRole('group', { name: 'Liquid asset coverage' }),
  ).toBeVisible();

  await liquidity
    .getByRole('row', { name: /^Liquid assets/ })
    .getByRole('link')
    .first()
    .click();
  await expect(page).toHaveURL(/\/accounts\?date=.*origin=financialHealth/);
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-90-days$/);
});

test('Wealth accumulation bridges Net worth over the Period and splits gross assets', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto('/financial-health?period=rolling-90-days');
  const wealth = region(page, 'Wealth accumulation');

  await expect(
    region(page, 'Key indicators').getByRole('group', { name: 'Change in Net worth' }),
  ).toBeVisible();
  const steps = wealth.getByRole('list', { name: 'What moved Net worth' }).getByRole('listitem');
  await expect(steps).toHaveText([
    /^Net worth at the end of /,
    /^Net cash flow/,
    /^FX effect/,
    /^Valuation effect/,
    /^Other balance changes/,
    /^Net worth today/,
  ]);
  await expect(
    wealth.getByRole('list', { name: 'Where gross assets sit' }).getByRole('listitem').first(),
  ).toHaveText(/^Liquid assets/);

  await steps.last().getByRole('link').click();
  await expect(page).toHaveURL(/\/accounts\?date=.*origin=financialHealth/);
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-90-days$/);
});

test('Wealth accumulation traces Other balance changes to an Account opened within the Period', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  const name = `Newly opened ${suffix}`;
  const id = await seedOpenedToday(name, 2_500_00);
  await page.goto('/financial-health?period=rolling-90-days');
  const causes = region(page, 'Wealth accumulation')
    .getByRole('list', { name: 'What is behind Other balance changes' })
    .getByRole('listitem')
    .filter({ hasText: name });

  await expect(causes).toHaveText(/Opening balance.*2'500\.00/);
  await causes.getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/accounts/${id}\\?period=rolling-90-days$`));
});

test('a value opens its Drill-down, which leads back to the page over its Period', async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);
  await page.goto('/financial-health?period=rolling-90-days');

  await region(page, 'Profitability')
    .getByRole('row', { name: /^Profit rate/ })
    .getByRole('link')
    .first()
    .click();

  await expect(page).toHaveURL(/\/drill\?.*origin=financialHealth/);
  await expect(
    page.getByRole('table', { name: 'Drill-down Transactions' }).getByText(description),
  ).toBeVisible();
  await page.getByRole('link', { name: `Back to ${NAME}` }).click();
  await expect(page).toHaveURL(/\/financial-health\?period=rolling-90-days$/);
  await expectPeriod(page, 'rolling-90-days');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('a row opens by touch, and nothing scrolls sideways', async ({ page }) => {
    await seedSalary(Date.now());
    await page.goto('/financial-health?period=rolling-90-days');
    const button = indicatorButton(page, 'Profitability', 'Profit');
    await hydrated(button);

    await button.tap();

    await expect(page.getByRole('group', { name: 'How Profit is worked out' })).toBeVisible();
    const widths = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth,
      tables: [...document.querySelectorAll('table')].map(
        ({ parentElement }) => parentElement!.scrollWidth - parentElement!.clientWidth,
      ),
    }));
    expect(widths.page).toBeLessThanOrEqual(390);
    expect(widths.tables.every((overflow) => overflow <= 0)).toBe(true);
  });
});

test('says there are no Transactions yet', async ({ page }) => {
  await setAsideTransactions();
  try {
    await page.goto('/financial-health');

    await expect(page.getByText(/^No Transactions yet\./)).toBeVisible();
    await expect(region(page, 'Profitability')).toHaveCount(0);
  } finally {
    await restoreTransactions();
  }
});
