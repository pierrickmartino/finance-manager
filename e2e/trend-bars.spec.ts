import { expect, test, type Locator, type Page } from '@playwright/test';
import { formatPeriod } from '../src/lib/format';
import { createAccount } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import {
  addWidget,
  createDashboard as createDashboardRecord,
} from '../src/server/services/dashboards';
import { swissToday } from '../src/server/services/fx/dates';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { widgetCard } from './support/dashboards';
import { withServices } from './support/services';

/**
 * Trend bars' plate (spec #211, ticket #297): hovering, focusing or tapping a trend card's bar
 * shows its Interval in full and its signed value; the latest bar's label hides meanwhile; each
 * bar still opens its Drill-down.
 */

const CARD = 'Net per month';

/** The month `back` months before today's: its key (YYYY-MM) and its name in full. */
function monthBefore(back: number): { key: string; inFull: string; day: string } {
  const [year, month] = swissToday().split('-').map(Number) as [number, number];
  const date = new Date(Date.UTC(year, month - 1 - back, 15));
  return {
    key: date.toISOString().slice(0, 7),
    day: date.toISOString().slice(0, 10),
    inFull: date.toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
  };
}

/**
 * A Dashboard with a trend card of the net per month over one Account, the running month to
 * date: 1'000.00 in per full month back, but 300.00 out two months back, and 10.00 out today.
 */
async function seedTrend(suffix: number): Promise<string> {
  return withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Trend bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Trend ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const book = (bookingDate: string, amountMinor: number) =>
      createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate,
        amountMinor,
        description: `Trend ${bookingDate}`,
      });
    for (let back = 1; back <= 5; back++) {
      await book(monthBefore(back).day, back === 2 ? -300_00 : 1000_00);
    }
    await book(swissToday(), -10_00);
    const dashboard = await createDashboardRecord(ctx, { name: `Trend ${suffix}` });
    await addWidget(ctx, dashboard.id, {
      name: CARD,
      visualisation: 'line',
      query: {
        dateRange: { kind: 'last', count: 5, unit: 'month', includeCurrent: true },
        rows: 'month',
        columns: null,
        filters: { accountIds: [account.id] },
      },
    });
    return dashboard.id;
  });
}

/** The bar of the month `back` months before today's. */
const barOf = (card: Locator, back: number): Locator =>
  card.getByRole('link', {
    name: new RegExp(`^${formatPeriod(monthBefore(back).key)}( \\(partial\\))?: `),
  });

const plateOf = (card: Locator): Locator => card.getByTestId('trend-bar-plate');

/** The latest bar's always-on label: the running month's 10.00 out. */
const latestLabel = (card: Locator): Locator => card.getByRole('figure').getByText(/^CHF\s?-10$/);

async function openTrend(page: Page): Promise<Locator> {
  const dashboardId = await seedTrend(Date.now());
  await page.goto(`/dashboards/${dashboardId}`);
  const card = widgetCard(page, CARD);
  await expect(barOf(card, 0)).toBeVisible();
  return card;
}

test("hovering a trend bar shows its Interval in full and its signed value; the latest bar's label hides meanwhile", async ({
  page,
}) => {
  const card = await openTrend(page);
  await expect(latestLabel(card)).toBeVisible();
  await expect(plateOf(card)).toHaveCount(0);

  await barOf(card, 2).hover();
  await expect(plateOf(card)).toHaveText(new RegExp(`^${monthBefore(2).inFull}CHF\\s?-300$`));
  await expect(latestLabel(card)).toHaveCount(0);

  // The running month's plate says "to date", and hangs inside the plot.
  await barOf(card, 0).hover();
  await expect(plateOf(card)).toHaveText(
    new RegExp(`^${monthBefore(0).inFull} to dateCHF\\s?-10$`),
  );
  const plate = (await plateOf(card).boundingBox())!;
  const figure = (await card.getByRole('figure').boundingBox())!;
  expect(plate.x).toBeGreaterThanOrEqual(figure.x);
  expect(plate.x + plate.width).toBeLessThanOrEqual(figure.x + figure.width);

  // Leaving the plot hides the plate, and the latest label is back.
  await page.mouse.move(0, 0);
  await expect(plateOf(card)).toHaveCount(0);
  await expect(latestLabel(card)).toBeVisible();

  // No native tooltip beside the plate; each bar keeps its accessible name.
  await expect(card.getByRole('figure').locator('[title]')).toHaveCount(0);
  await expect(barOf(card, 0)).toHaveAccessibleName(
    new RegExp(`^${formatPeriod(monthBefore(0).key)} \\(partial\\): CHF\\s?-10$`),
  );
});

test('focusing a trend bar from the keyboard shows its plate, and Enter opens its Drill-down', async ({
  page,
}) => {
  const card = await openTrend(page);

  await barOf(card, 4).focus();
  await page.keyboard.press('Tab');
  await expect(barOf(card, 3)).toBeFocused();
  await expect(plateOf(card)).toHaveText(new RegExp(`^${monthBefore(3).inFull}CHF\\s?1.000$`));
  await expect(latestLabel(card)).toHaveCount(0);

  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText("1 Transaction, total CHF 1'000.00");
});

test('at phone width every trend bar keeps its plate, without a horizontal scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const card = await openTrend(page);

  await barOf(card, 5).hover();
  await expect(plateOf(card)).toHaveText(new RegExp(`^${monthBefore(5).inFull}CHF\\s?1.000$`));
  const plate = (await plateOf(card).boundingBox())!;
  const figure = (await card.getByRole('figure').boundingBox())!;
  expect(plate.x).toBeGreaterThanOrEqual(figure.x);
  expect(plate.x + plate.width).toBeLessThanOrEqual(figure.x + figure.width);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true });

  test("a trend bar's first tap shows its plate, the second opens its Drill-down", async ({
    page,
  }) => {
    const card = await openTrend(page);
    const url = page.url();

    await barOf(card, 2).tap();
    await expect(plateOf(card)).toHaveText(new RegExp(`^${monthBefore(2).inFull}CHF\\s?-300$`));
    await expect(latestLabel(card)).toHaveCount(0);
    expect(page.url()).toBe(url);

    await barOf(card, 2).tap();
    await expect(page.getByRole('status')).toHaveText('1 Transaction, total CHF -300.00');
  });
});
