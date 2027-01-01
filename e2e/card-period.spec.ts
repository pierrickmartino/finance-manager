import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../src/server/services/fx/dates';
import {
  columns,
  LAST_YEAR,
  pickPeriod,
  QUARTERLY_PRESET,
  QUARTERLY_START_YEAR,
  QUARTERS,
  region,
  ROLLING_MONTHS,
  seedOldPurchase,
  seedPurchase,
  seedSalary,
  TODAY,
} from './support/analytics';
import { seedEurRates } from './support/eur-rates';
import { withServices } from './support/services';
import { withoutSectionReveal } from './support/view-transitions';

// The sections' fade-in has its own spec (analytics-reveal.spec.ts); these measure and point.
test.beforeEach(({ page }) => withoutSectionReveal(page));

/**
 * Analytics' Card Periods (spec #205, ADR-0018): each pinnable Card's Period dropdown and its
 * mark, pins kept as the page's Period moves, through a Drill-down and back, until Same as page.
 */

/** Analytics' search parameters, as the page reads them. */
const searchOf = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);

/** A Card's Period dropdown, named for the Card. */
const cardPeriod = (page: Page, name: string) =>
  region(page, name).getByLabel(`Period for ${name}`, { exact: true });

/** Profit per interval over Last 12 months: the months it reaches into, then the Total. */
const MONTHLY_COLUMNS = ROLLING_MONTHS + 1;

const cardPeriodMark = (page: Page, name: string) =>
  region(page, name).getByTestId('card-period-mark');

/** Spending by Category's ring part for this run's seeded Furniture, by its full name. */
const furniturePart = (group: string) => new RegExp(`^${group} › Furniture`);

test("pinning Spending by Category reads it over its own Period, which it keeps when the page's changes, through a Drill-down and back, until Same as page", async ({
  page,
}) => {
  const suffix = Date.now();
  const { description, group } = await seedPurchase(suffix);
  await seedOldPurchase(suffix, `Spending account ${suffix}`);
  const name = 'Spending by Category';
  const section = region(page, name);
  const picker = cardPeriod(page, name);

  // Unpinned: it follows the page's Period as a ring, and shows no mark.
  await page.goto('/analytics?period=rolling-12-months');
  await expect(section.getByRole('link', { name: furniturePart(group) })).toBeVisible();
  await expect(section.getByTestId('ring')).toBeVisible();
  await expect(picker).toHaveValue('');
  await expect(cardPeriodMark(page, name)).toHaveCount(0);
  await expect(picker).toHaveAccessibleDescription(/^Follows the page's Period/);
  await expect(page.getByTestId('pinned-count')).toHaveCount(0);

  // Pinned by keyboard: read over Since last year, its preset marked; the rest of the page
  // still reads Last 12 months.
  await picker.focus();
  await picker.selectOption('this-year-and-last-1');
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'rolling-12-months', 'spending-by-category': 'this-year-and-last-1' });
  // The header's mark names the pinned Period.
  await expect(cardPeriodMark(page, name)).toHaveText(`Pinned to Since ${LAST_YEAR}`);
  // What a pin means, said by the chip and, for the page, by the Period control.
  await expect(picker).toHaveAccessibleDescription(/keeps its own Period when the page's changes/);
  await expect(page.getByTestId('pinned-count')).toHaveText(
    '1 Card keeps its own Period when this one changes. Unpin it',
  );
  await expect(section.getByRole('link', { name: furniturePart(group) })).toBeVisible();
  await expect(
    region(page, 'Key figures')
      .getByRole('group', { name: 'Net cash flow', exact: true })
      .getByText('Last 12 months', { exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await columns(page, 'Profit per interval')).length)
    .toBe(MONTHLY_COLUMNS);

  // A pick equal to the page's Period is a pin too, and the page's Period moving leaves it be.
  await pickPeriod(page, 'year-to-date');
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'year-to-date', 'spending-by-category': 'this-year-and-last-1' });
  await expect(picker).toHaveValue('this-year-and-last-1');
  await expect(cardPeriodMark(page, name)).toHaveText(`Pinned to Since ${LAST_YEAR}`);
  await expect(section.getByTestId('ring')).toBeVisible();

  // A Category's Drill-down, and back to the page with its Period and the pin.
  await section.getByRole('link', { name: new RegExp(`^${group} › Furniture`) }).click();
  await expect(page).toHaveURL(/\/drill\?.*originSpendingByCategory=this-year-and-last-1/);
  await expect(
    page
      .getByRole('table', { name: 'Drill-down Transactions' })
      .getByText(description, { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'year-to-date', 'spending-by-category': 'this-year-and-last-1' });
  await expect(cardPeriodMark(page, name)).toBeVisible();

  // Same as page: the pin and its mark go, and the Card reads the page's Period again.
  await picker.selectOption({ value: '' });
  await expect.poll(() => searchOf(page)).toEqual({ period: 'year-to-date' });
  await expect(cardPeriodMark(page, name)).toHaveCount(0);
  await expect(page.getByTestId('pinned-count')).toHaveCount(0);
  await expect(section.getByRole('link', { name: furniturePart(group) })).toBeVisible();
});

test("on a phone a pinned Card's Period dropdown and mark fit its header", async ({ page }) => {
  const suffix = Date.now();
  await seedPurchase(suffix);
  await seedOldPurchase(suffix, `Spending account ${suffix}`);
  const name = 'Spending by Category';
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/analytics?period=rolling-12-months&spending-by-category=this-year-and-last-4');
  const section = region(page, name);
  await expect(cardPeriodMark(page, name)).toBeVisible();

  const card = (await section.boundingBox())!;
  for (const part of [cardPeriod(page, name), cardPeriodMark(page, name)]) {
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(card.x);
    expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
  }
  const pageOverflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(pageOverflows).toBe(false);
});

test('a hand-edited pin on a Card without a dropdown, or an invalid one, is ignored', async ({
  page,
}) => {
  const suffix = Date.now();
  const { group } = await seedPurchase(suffix);
  await seedOldPurchase(suffix, `Spending account ${suffix}`);
  const name = 'Spending by Category';

  await page.goto('/analytics?from=2024-03-01&key-figures=year-to-date&spending-by-category=week');
  await expect(region(page, name).getByRole('link', { name: furniturePart(group) })).toBeVisible();
  await expect(cardPeriod(page, name)).toHaveValue('');
  await expect(cardPeriodMark(page, name)).toHaveCount(0);
  await expect(region(page, 'Key figures').getByLabel(/^Period for /)).toHaveCount(0);
});

test('pinning Income vs. expense and Profit per interval reads them over a Period read by quarter while the page reads months, each keeping the other pin through a Drill-down and back', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const name = 'Profit per interval';
  const bothPinned = {
    period: 'rolling-12-months',
    'income-vs-expense': QUARTERLY_PRESET,
    'profit-per-interval': QUARTERLY_PRESET,
  };

  // Unpinned: by month, as the page's Last 12 months.
  await page.goto('/analytics?period=rolling-12-months');
  await expect.poll(async () => (await columns(page, name)).length).toBe(MONTHLY_COLUMNS);

  await cardPeriod(page, 'Income vs. expense').selectOption(QUARTERLY_PRESET);
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'rolling-12-months', 'income-vs-expense': QUARTERLY_PRESET });
  await expect(cardPeriodMark(page, 'Income vs. expense')).toHaveText(
    `Pinned to Since ${QUARTERLY_START_YEAR}`,
  );
  await cardPeriod(page, name).selectOption(QUARTERLY_PRESET);
  await expect.poll(() => searchOf(page)).toEqual(bothPinned);
  await expect(cardPeriodMark(page, name)).toBeVisible();
  await expect.poll(async () => (await columns(page, name)).length).toBe(QUARTERS + 1);
  // Its Profit under the table reads quarters too.
  await expect(region(page, name).getByText(/^Quarterly average$/)).toBeVisible();

  // A figure opens its Transactions, and the way back keeps both pins.
  await region(page, name).getByRole('link').first().click();
  await expect(page).toHaveURL(
    new RegExp(`/drill\\?.*originProfitPerInterval=${QUARTERLY_PRESET}`),
  );
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect.poll(() => searchOf(page)).toEqual(bothPinned);
  await expect(cardPeriodMark(page, name)).toBeVisible();

  // Same as page: back to months, its mark gone, the other pin kept.
  await cardPeriod(page, name).selectOption({ value: '' });
  const { 'profit-per-interval': _unpinned, ...others } = bothPinned;
  await expect.poll(() => searchOf(page)).toEqual(others);
  await expect(cardPeriodMark(page, name)).toHaveCount(0);
  await expect.poll(async () => (await columns(page, name)).length).toBe(MONTHLY_COLUMNS);
});

test('a former Categories per interval, Net cash flow or Income and expense per interval pin is ignored: Analytics reads as usual, keeping the other pins', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);

  await page.goto(
    '/analytics?period=rolling-12-months&categories-per-interval=this-year-and-last-4&net-cash-flow=all-time&income-and-expense-per-interval=all-time&profit-per-interval=this-year-and-last-1',
  );

  await expect(cardPeriodMark(page, 'Profit per interval')).toHaveText(
    `Pinned to Since ${LAST_YEAR}`,
  );
  for (const gone of [
    'Categories per interval',
    'Net cash flow',
    'Income and expense per interval',
  ]) {
    // No Card of that name; Net cash flow is still a Key figure, a group, not a region.
    await expect(page.getByRole('region', { name: gone, exact: true })).toHaveCount(0);
  }
});

test("pinning Profit and loss compares it with its own Comparison period, the Key figures' changes unmoved, through a Drill-down and back, until Same as page", async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const name = 'Profit and loss';
  const statement = region(page, name);
  const picker = cardPeriod(page, name);
  const statementRow = (row: string) =>
    statement
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: new RegExp(`^${row}`) }) });
  const statementChange = (row: string) => statementRow(row).getByRole('link', { name: / vs / });
  const keyFigureChange = (figure: string) =>
    region(page, 'Key figures')
      .getByRole('group', { name: figure, exact: true })
      .getByRole('link', { name: / vs / });
  const nameOf = async (link: ReturnType<Page['getByRole']>) =>
    (await link.getAttribute('aria-label'))!;

  // Unpinned: it shares the Key figures' comparison and shows no mark.
  await page.goto('/analytics?period=rolling-12-months');
  await expect(statementChange('Income')).toBeVisible();
  await expect(picker).toHaveValue('');
  await expect(cardPeriodMark(page, name)).toHaveCount(0);
  const unpinned = await nameOf(statementChange('Net cash flow'));
  const keyFigures = await Promise.all(
    ['Net worth', 'Net cash flow'].map(keyFigureChange).map(nameOf),
  );
  expect(unpinned).toBe(keyFigures[1]);

  // Pinned to Year to date: compared with the same stretch of last year, the Key figures still
  // compared over Last 12 months.
  await picker.focus();
  await picker.selectOption('year-to-date');
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'rolling-12-months', 'profit-and-loss': 'year-to-date' });
  await expect(cardPeriodMark(page, name)).toHaveText('Pinned to Year to date');
  for (const row of ['Income', 'Expense', 'Profit', 'Net cash flow']) {
    await expect(statementChange(row)).toHaveAccessibleName(
      new RegExp(` vs 01\\.01\\.${LAST_YEAR}( – [\\d.]+)?$`),
    );
  }
  expect(
    await Promise.all(['Net worth', 'Net cash flow'].map(keyFigureChange).map(nameOf)),
  ).toEqual(keyFigures);

  // The page's Period moving leaves the pin be.
  await pickPeriod(page, 'rolling-24-months');
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'rolling-24-months', 'profit-and-loss': 'year-to-date' });
  await expect(picker).toHaveValue('year-to-date');
  await expect(statementChange('Income')).toHaveAccessibleName(
    new RegExp(` vs 01\\.01\\.${LAST_YEAR}( – [\\d.]+)?$`),
  );

  // Income's Drill-down over Year to date, and back to the page with its Period and the pin.
  await statementRow('Income')
    .getByRole('link', { name: /^Income: / })
    .click();
  await expect(page).toHaveURL(/\/drill\?.*originProfitAndLoss=year-to-date/);
  await expect(
    page
      .getByRole('table', { name: 'Drill-down Transactions' })
      .getByText(description, { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'rolling-24-months', 'profit-and-loss': 'year-to-date' });
  await expect(cardPeriodMark(page, name)).toBeVisible();

  // Same as page: the pin and its mark go, and it shares the Key figures' comparison again.
  await picker.selectOption({ value: '' });
  await expect.poll(() => searchOf(page)).toEqual({ period: 'rolling-24-months' });
  await expect(cardPeriodMark(page, name)).toHaveCount(0);
  await expect(statementChange('Net cash flow')).toHaveAccessibleName(
    await nameOf(keyFigureChange('Net cash flow')),
  );
});

test("the pinned Cards' note sets every one back to the page's Period at once, keeping it", async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto(
    '/analytics?period=rolling-12-months&spending-by-category=all-time&profit-per-interval=year-to-date',
  );
  const note = page.getByTestId('pinned-count');
  await expect(note).toContainText('2 Cards keep their own Period when this one changes.');

  await note.getByRole('link', { name: 'Unpin all' }).click();

  await expect.poll(() => searchOf(page)).toEqual({ period: 'rolling-12-months' });
  await expect(note).toHaveCount(0);
  await expect(cardPeriodMark(page, 'Spending by Category')).toHaveCount(0);
});

/** The EUR FX rate Card's start figure: the first of its figures. */
const rateStart = (page: Page) => region(page, 'EUR FX rate').getByRole('definition').first();

test("pinning the EUR FX rate reads it over its own Period, which it keeps when the page's changes, through another Card's Drill-down and back, until Same as page", async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  // Each preset starts after a different rate: Last 12 months after 0.9000, Last 24 months
  // after 0.9100, Last 36 months after 0.9200.
  const restore = await seedEurRates([
    [addDays(TODAY, -1130), '0.92'],
    [addDays(TODAY, -760), '0.91'],
    [addDays(TODAY, -400), '0.90'],
    [addDays(TODAY, -3), '0.9306'],
  ]);
  const name = 'EUR FX rate';
  const picker = cardPeriod(page, name);
  try {
    await page.goto('/analytics?period=rolling-12-months');
    await expect(rateStart(page)).toHaveText('0.9000');
    await expect(cardPeriodMark(page, name)).toHaveCount(0);

    await picker.selectOption('rolling-36-months');
    await expect
      .poll(() => searchOf(page))
      .toEqual({ period: 'rolling-12-months', 'eur-fx-rate': 'rolling-36-months' });
    await expect(cardPeriodMark(page, name)).toHaveText('Pinned to Last 36 months');
    await expect(rateStart(page)).toHaveText('0.9200');

    // The page's Period moves; the pin stays (unpinned, it would start at 0.9100).
    await pickPeriod(page, 'rolling-24-months');
    await expect
      .poll(() => searchOf(page))
      .toEqual({ period: 'rolling-24-months', 'eur-fx-rate': 'rolling-36-months' });
    await expect(picker).toHaveValue('rolling-36-months');
    await expect(rateStart(page)).toHaveText('0.9200');

    // Another Card's Drill-down carries the pin, and the way back keeps it.
    await region(page, 'Profit per interval').getByRole('link').first().click();
    await expect(page).toHaveURL(/\/drill\?.*originEurFxRate=rolling-36-months/);
    await page.getByRole('link', { name: 'Back to Analytics' }).click();
    await expect
      .poll(() => searchOf(page))
      .toEqual({ period: 'rolling-24-months', 'eur-fx-rate': 'rolling-36-months' });
    await expect(cardPeriodMark(page, name)).toBeVisible();
    await expect(rateStart(page)).toHaveText('0.9200');

    // Same as page: it reads the page's Last 24 months again.
    await picker.selectOption({ value: '' });
    await expect.poll(() => searchOf(page)).toEqual({ period: 'rolling-24-months' });
    await expect(cardPeriodMark(page, name)).toHaveCount(0);
    await expect(rateStart(page)).toHaveText('0.9100');
  } finally {
    await withServices(restore);
  }
});

test("on a phone the pinned EUR FX rate's Period dropdown and mark fit its header", async ({
  page,
}) => {
  const name = 'EUR FX rate';
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/analytics?period=rolling-12-months&eur-fx-rate=this-year-and-last-4');
  const card = (await region(page, name).boundingBox())!;
  await expect(cardPeriodMark(page, name)).toBeVisible();
  for (const part of [cardPeriod(page, name), cardPeriodMark(page, name)]) {
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(card.x);
    expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
  }
  const pageOverflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(pageOverflows).toBe(false);
});
