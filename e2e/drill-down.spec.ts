import { expect, test } from '@playwright/test';
import { DEFAULT_PERIOD, unpinnedPage } from '../src/lib/analytics/period';
import { drillUrl } from '../src/lib/reporting/drill-link';
import { analyticsDrillOrigin } from '../src/lib/reporting/drill-origin';
import { DEFAULT_REPORT_QUERY } from '../src/lib/reporting/report-params';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import type { ReportQuery } from '../src/server/services/reporting';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { withServices } from './support/services';

/**
 * The Drill-down page (GLOSSARY: Drill-down), opened from its link as Analytics builds it: the
 * number worked out from its Transactions, the filters it was counted under, and the way back.
 * What each Analytics figure opens is analytics.spec.ts.
 */

const FROM_ANALYTICS = analyticsDrillOrigin(unpinnedPage(DEFAULT_PERIOD));

const dayBefore = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** An Account spending each amount, `days` before today; returns its id and names. */
async function seedSpending(suffix: number, spends: readonly (readonly [number, number])[]) {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Drill bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Drill account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    for (const [days, amountMinor] of spends) {
      await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate: dayBefore(days),
        amountMinor,
        description: `Drill ${days}`,
      });
    }
    return { accountId: account.id, bankName: bank.name, accountName: account.name };
  });
}

/** -120.00 and -2'400.00 over the last six months, by Account. */
const sixMonths = (accountId: string): ReportQuery => ({
  ...DEFAULT_REPORT_QUERY,
  dateRange: { kind: 'last', count: 6, unit: 'month', includeCurrent: false },
  rows: 'account',
  columns: null,
  filters: { accountIds: [accountId] },
});

test('a Drill-down works out its number, names its filters and leads back to Analytics', async ({
  page,
}) => {
  const { accountId, bankName, accountName } = await seedSpending(Date.now(), [
    [40, -120_00],
    [70, -2400_00],
  ]);

  await page.goto(drillUrl({ query: sixMonths(accountId), origin: FROM_ANALYTICS }, {}));
  await expect(page.getByRole('status')).toHaveText("2 Transactions, total CHF -2'520.00");
  await expect(page.getByLabel('Filters')).toContainText(`Accounts: ${bankName} · ${accountName}`);
  await expect(page.getByLabel('Filters')).toContainText('Capital left out · Transfers left out');
  await expect(
    page.getByRole('table', { name: 'Drill-down Transactions' }).getByRole('columnheader', {
      name: 'Counted (CHF)',
    }),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=rolling-12-months$/);
});

test('an average Drill-down works it out as the sum over its months', async ({ page }) => {
  const { accountId } = await seedSpending(Date.now(), [
    [40, -120_00],
    [70, -2400_00],
  ]);
  const query: ReportQuery = { ...sixMonths(accountId), measure: 'average', averagePer: 'month' };

  await page.goto(drillUrl({ query, origin: FROM_ANALYTICS }, { row: accountId }));
  await expect(page.getByRole('status')).toHaveText(
    "CHF -2'520.00 ÷ 6 months = CHF -420.00 / month",
  );
});

test('a forged or former origin (a Dashboard, a Widget, the editor) leads back to Analytics', async ({
  page,
}) => {
  for (const origin of [
    'origin=https%3A%2F%2Fexample.com&originId=..%2F..%2Fsettings',
    'origin=dashboard&originId=0b6f4c1e-3a52-4d8e-9a7e-1f2d3c4b5a60',
    'origin=widget&originId=0b6f4c1e-3a52-4d8e-9a7e-1f2d3c4b5a60',
    '',
  ]) {
    await page.goto(`/drill?${origin}`);
    await expect(page.getByRole('link', { name: 'Back to Analytics' })).toHaveAttribute(
      'href',
      '/analytics?period=rolling-12-months',
    );
  }
});

test('a former Drill-down link under Widgets opens the same Drill-down', async ({ page }) => {
  const { accountId } = await seedSpending(Date.now(), [[40, -120_00]]);
  const href = drillUrl({ query: sixMonths(accountId), origin: FROM_ANALYTICS }, {});

  await page.goto(href.replace(/^\/drill/, '/widgets/drill'));
  await expect(page.getByRole('status')).toBeVisible();
  const url = new URL(page.url());
  expect(`${url.pathname}${url.search}`).toBe(href);
  await expect(page.getByRole('status')).toHaveText('1 Transaction, total CHF -120.00');
});

test('a former Dashboard or Widget page opens Analytics', async ({ page }) => {
  for (const path of [
    '/dashboards',
    '/dashboards/0b6f4c1e-3a52-4d8e-9a7e-1f2d3c4b5a60/edit',
    '/widgets',
    '/widgets/new?rows=month',
    '/reports/builder',
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/analytics(\?|$)/);
  }
});
