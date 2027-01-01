import { expect, test, type Locator, type Page } from '@playwright/test';
import { periodDates } from '../src/lib/analytics/period';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS, formatPeriod } from '../src/lib/format';
import { createAccount, listAccounts } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import {
  createHolder,
  createLifePolicy,
  deleteLifePolicy,
  recordLifePolicyValue,
} from '../src/server/services/pension';
import {
  createRealEstate,
  deleteRealEstate,
  recordValuation,
} from '../src/server/services/real-estate';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { backfillRates, type EcbRateSource } from '../src/server/services/fx';
import { addDays, swissToday } from '../src/server/services/fx/dates';
import { editClassification } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { keepFxRates, type RestoreFxRates } from './support/attention';
import { card, cardPlaceholder } from './support/card-layout';
import { setAsideEurRates } from './support/eur-rates';
import { expectDirections, seedDirections } from './support/recent-transactions';
import { hydrated } from './support/hydration';
import { withServices } from './support/services';
import { whileTableLocked } from './support/table-lock';
import {
  columns,
  CURRENT_MONTH,
  expectPeriod,
  heatmap,
  MONTH,
  monthsAgo,
  periodControl,
  pickPeriod,
  QUARTER,
  QUARTERLY_PRESET,
  QUARTERLY_START_YEAR,
  QUARTERS,
  region,
  restoreTransactions,
  ROLLING_MONTHS,
  ROLLING_START,
  seedGrocery,
  seedOldPurchase,
  seedPurchase,
  seedSalary,
  setAsideTransactions,
  STARTS,
  TODAY,
  YEAR,
} from './support/analytics';
import { withoutSectionReveal } from './support/view-transitions';

const writeDate = createFormatter(DEFAULT_DISPLAY_SETTINGS).date;

// The sections' fade-in has its own spec (analytics-reveal.spec.ts); these measure and point.
test.beforeEach(({ page }) => withoutSectionReveal(page));

/**
 * Analytics (spec #170, #204): the Period control, and each section drawn as its own
 * card: Spending insights, Recent transactions, Income vs. expense, Account balances in CHF,
 * Income by Category, Spending by Category, and the Profit per interval heatmap.
 * Each Card's own Period is card-period.spec.ts; Categories per interval, a page of its own now,
 * is categories-per-interval.spec.ts.
 */

test('/ lands on Analytics over Last 12 months, its dates in words', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/analytics$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Analytics' })).toBeVisible();
  await expectPeriod(page, 'rolling-12-months');
  // Presets only: no Custom, no start date to type, no Show button.
  const control = periodControl(page);
  await expect(control.getByRole('option', { name: 'Custom' })).toHaveCount(0);
  await expect(control.getByLabel('From', { exact: true })).toHaveCount(0);
  await expect(control.getByRole('button')).toHaveCount(0);
  await expect(
    page
      .getByTestId('page-header')
      .getByText(periodDates({ from: ROLLING_START, to: TODAY }, writeDate)),
  ).toBeVisible();
});

test('a `period` that names no preset reads as Last 12 months, and the header says so', async ({
  page,
}) => {
  const header = page.getByTestId('page-header');
  const notice = 'Unknown Period “30d”: showing Last 12 months.';

  await page.goto('/analytics?period=30d');
  await expectPeriod(page, 'rolling-12-months');
  await expect(header.getByRole('status')).toHaveText(notice);

  // A known Period says nothing of the kind.
  await page.goto('/analytics?period=rolling-24-months');
  await expect(header.getByRole('status')).toHaveCount(0);

  // Categories per interval reads its Period the same way.
  await page.goto('/analytics/categories?period=30d');
  await expect(header.getByRole('status')).toHaveText(notice);
});

test('the Cards read over the Period stand under one heading, their titles a level below; Account balances, beside the statement, titles itself', async ({
  page,
}) => {
  await seedPurchase(Date.now());
  const groups = {
    Breakdown: [
      'Income by Category',
      'Spending by Category',
      'Income vs. expense',
      'Profit per interval',
    ],
  };

  await page.goto('/analytics');
  for (const [group, cards] of Object.entries(groups)) {
    const section = region(page, group);
    await expect(
      section.getByRole('heading', { level: 2, name: group, exact: true }),
    ).toBeVisible();
    for (const card of cards) {
      await expect(
        section.getByRole('heading', { level: 3, name: card, exact: true }),
      ).toBeVisible();
    }
  }
  // Account balances stands in the aside, under no group's heading: a section of the page.
  await expect(
    page
      .getByRole('complementary')
      .getByRole('heading', { level: 2, name: 'Account balances in CHF', exact: true }),
  ).toBeVisible();
  for (const gone of ['Balances and categories', 'Per interval']) {
    await expect(page.getByRole('heading', { name: gone, exact: true })).toHaveCount(0);
  }
  // A Card that follows the page shows its Period as an icon, its name kept for the dropdown.
  const spending = region(page, 'Spending by Category');
  await expect(spending.getByTestId('card-period-mark')).toHaveCount(0);
  await expect(spending.getByLabel('Period for Spending by Category')).toHaveValue('');
  await expect(spending.getByText('Same as page', { exact: true })).toHaveCount(0);
  // Its hint, a hover title, also shows as a plate while the dropdown has keyboard focus.
  const hint = spending
    .getByText("Follows the page's Period. Pick a preset to pin this Card to its own.", {
      exact: true,
    })
    .last();
  await expect(hint).toBeHidden();
  await spending.getByLabel('Period for Spending by Category').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(hint).toBeVisible();
});

test('picking a Period preset reads every section over it, and a Drill-down returns to it', async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const name = 'Profit per interval';
  const netCashFlowFigure = region(page, 'Key figures').getByRole('group', {
    name: 'Net cash flow',
    exact: true,
  });
  const figureCaption = (period: string) => netCashFlowFigure.getByText(period, { exact: true });

  // Last 12 months: a month each, the first cut short (unless it starts on the 1st), marked
  // "partial" under its name, and the current one "to date", then Total.
  await page.goto('/analytics');
  await expect(heatmap(page, name)).toBeVisible();
  let headers = await columns(page, name);
  expect(headers).toHaveLength(ROLLING_MONTHS + 1);
  // Over 13 months the first and last share a month's name, so both carry their year.
  const [month, year] = CURRENT_MONTH.split(' ');
  const running = ROLLING_MONTHS === 13 ? `${month} ’${year!.slice(2)}` : month;
  expect(headers.slice(-2)).toEqual([`${running}\nto date`, 'Total']);
  expect(headers[0]!.endsWith('\npartial')).toBe(ROLLING_MONTHS === 13);
  if (ROLLING_MONTHS === 13) {
    expect(headers[0]).toBe(`${month} ’${String(Number(year) - 1).slice(2)}\npartial`);
  }
  // Capital's row shows only when something in the Period is booked to Capital.
  for (const row of ['Income', 'Expense', 'Profit', 'Net cash flow']) {
    await expect(
      heatmap(page, name).getByRole('rowheader', { name: row, exact: true }),
    ).toBeVisible();
  }
  // Profit and loss: the whole Period's statement (a row's name may carry its note on what other
  // tests' data leaves out).
  for (const row of ['Income', 'Expense', 'Profit', 'Net cash flow']) {
    await expect(
      region(page, 'Profit and loss').getByRole('rowheader', { name: new RegExp(`^${row}`) }),
    ).toBeVisible();
  }

  // Since last year, or the year before in January: by quarter, from 1 January of that year.
  await pickPeriod(page, QUARTERLY_PRESET);
  await expect(page).toHaveURL(new RegExp(`/analytics\\?period=${QUARTERLY_PRESET}$`));
  await expect(
    heatmap(page, name)
      .getByRole('columnheader')
      .nth(QUARTERS - 1),
  ).toHaveText(`${formatPeriod(QUARTER)} to date`);
  headers = await columns(page, name);
  expect(headers).toHaveLength(QUARTERS + 1);
  await expect(figureCaption(`Since ${QUARTERLY_START_YEAR}`)).toBeVisible();

  // Since four years ago: by year, the first four years before this one.
  await pickPeriod(page, 'this-year-and-last-4');
  await expect(page).toHaveURL(/\/analytics\?period=this-year-and-last-4$/);
  await expect(heatmap(page, name).getByRole('columnheader').nth(4)).toHaveText(`${YEAR} to date`);
  headers = await columns(page, name);
  expect(headers).toHaveLength(5 + 1);
  expect(headers[0]).toBe(String(Number(YEAR) - 4));
  await expect(figureCaption(`Since ${Number(YEAR) - 4}`)).toBeVisible();
  await expect(
    heatmap(page, name).getByRole('link', {
      name: new RegExp(`^Net cash flow, ${YEAR} to date: `),
    }),
  ).toBeVisible();

  // A reload keeps the Period.
  await page.reload();
  await expectPeriod(page, 'this-year-and-last-4');

  // The current year's income opens the Transactions behind it, with a way back to the Period.
  await heatmap(page, name)
    .getByRole('link', { name: new RegExp(`^Income, ${YEAR} to date: `) })
    .click();
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  await expect(
    page.getByRole('table', { name: 'Drill-down Transactions' }).getByText(description),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=this-year-and-last-4$/);
  await expectPeriod(page, 'this-year-and-last-4');
});

test('a former custom start date link redirects to the default Period, keeping its pins', async ({
  page,
}) => {
  await page.goto('/analytics?from=2024-03-01&spending-by-category=year-to-date');
  await expect(page).toHaveURL(
    /\/analytics\?period=rolling-12-months&spending-by-category=year-to-date$/,
  );
  await expectPeriod(page, 'rolling-12-months');
});

test('a former Period view link redirects to its nearest Period', async ({ page }) => {
  for (const [view, period] of [
    ['month', 'rolling-12-months'],
    ['quarter', 'this-year-and-last-1'],
    ['year', 'this-year-and-last-4'],
  ] as const) {
    await page.goto(`/analytics?period=${view}`);
    await expect(page).toHaveURL(new RegExp(`/analytics\\?period=${period}$`));
    await expectPeriod(page, period);
  }
});

test('a former Span link redirects to the same Period preset', async ({ page }) => {
  await page.goto('/analytics?span=year-to-date');
  await expect(page).toHaveURL(/\/analytics\?period=year-to-date$/);
  await expectPeriod(page, 'year-to-date');
});

test('Spending insights judges the last complete month whatever the Period and opens its Transactions', async ({
  page,
}) => {
  const suffix = Date.now();
  const description = `Analytics groceries ${suffix}`;
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Insights bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Insights account ${suffix}`,
      currency: 'CHF',
      openingBalanceMinor: 0,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Living ${suffix}`, type: 'expense' });
    const groceries = await createCategory(ctx, { groupId: group.id, name: 'Groceries' });
    // Two complete months with spending: the insight compares the latest with the one before.
    for (const [bookingDate, label] of [
      [monthsAgo(2), `${description} before`],
      [monthsAgo(1), description],
    ] as const) {
      const transaction = await createManualTransaction(ctx, {
        accountId: account.id,
        bookingDate,
        amountMinor: -12_34,
        description: label,
      });
      await editClassification(ctx, transaction.id, { categoryId: groceries.id });
    }
  });
  await seedOldPurchase(suffix, `Insights account ${suffix}`);
  // Income too: the insight reads income against expense, so it needs both.
  await seedSalary(suffix);

  // In January Year to date holds no complete month; the insight speaks of the last one anyway.
  await page.goto('/analytics?period=year-to-date');
  const latest = page.getByRole('link', { name: /^See .+ \d{4}'s Transactions/ });
  await expect(
    page.getByRole('heading', { name: /^Spending in [A-Z][a-z]{2} \d{4}$/ }),
  ).toBeVisible();
  await latest.click();
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  await expect(
    page.getByRole('table', { name: 'Drill-down Transactions' }).getByText(description, {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=year-to-date$/);
});

test('on a phone the Period control stays at the top and the heatmap scrolls inside its card', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  // Short, so the page scrolls past the control with one section.
  await page.setViewportSize({ width: 390, height: 420 });
  await page.goto('/analytics');
  await expect(heatmap(page, 'Profit per interval')).toBeVisible();

  const control = page.getByTestId('page-header');
  const top = (await control.boundingBox())!.y;
  await page.evaluate((by) => window.scrollTo(0, by), top + 20);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(top);
  // Right under the app bar, which stays in view too
  const bar = (await page.getByRole('banner').boundingBox())!;
  expect(bar.y).toBe(0);
  await expect.poll(async () => (await control.boundingBox())?.y).toBe(bar.height);

  // The page never scrolls sideways: the heatmap does, inside its card.
  const pageOverflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(pageOverflows).toBe(false);
  const scroller = region(page, 'Profit per interval').locator('figure');
  expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
    true,
  );
});

test("draws no Net worth card: Net worth is the Key figures' figure alone", async ({ page }) => {
  await seedSalary(Date.now());
  await page.goto('/analytics');
  await expect(region(page, 'Recent transactions')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your net worth today' })).toHaveCount(0);
  await expect(
    region(page, 'Key figures').getByRole('group', { name: 'Net worth', exact: true }),
  ).toBeVisible();
});

test('Key figures open Analytics as one ruled row of two, Net worth and Net cash flow, at every width', async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);
  const grocery = await seedGrocery(suffix);
  await seedOldPurchase(suffix);
  const keyFigures = region(page, 'Key figures');
  const tiles = ['Net worth', 'Net cash flow'].map((name) =>
    keyFigures.getByRole('group', { name, exact: true }),
  );
  const amountOf = (index: number) => tiles[index]!.getByRole('link', { name: /^-?CHF / });
  const boxes = async () => {
    await expect(keyFigures).not.toHaveAttribute('aria-busy');
    return Promise.all(tiles.map(async (tile) => (await tile.boundingBox())!));
  };

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/analytics');
  for (const index of [0, 1]) await expect(amountOf(index)).toBeVisible();
  await expect(keyFigures.getByRole('group')).toHaveCount(2);
  await expect(tiles[0]!.getByText('Today', { exact: true }).first()).toBeVisible();
  await expect(tiles[1]!.getByText('Last 12 months', { exact: true })).toBeVisible();
  // Each figure reads when it stands top right, beside its label.
  const captionBeside = async (tile: (typeof tiles)[number], caption: string) => {
    const label = (await tile.getByRole('heading').boundingBox())!;
    // The caption, first: a sparkline's end under it may say the same ("Today").
    const box = (await tile.getByText(caption, { exact: true }).first().boundingBox())!;
    return box.x > label.x + label.width && box.y < label.y + label.height;
  };
  expect(await captionBeside(tiles[0]!, 'Today')).toBe(true);
  expect(await captionBeside(tiles[1]!, 'Last 12 months')).toBe(true);

  // Above Profit and loss, both in one row of equal figures, the second ruled off from the
  // first: they meet at a rule, with no tile around them and no gap between. A phone too.
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const [netWorth, netCashFlow] = await boxes();
    const statement = (await region(page, 'Profit and loss').boundingBox())!;
    expect(netCashFlow!.y, `${width}px`).toBe(netWorth!.y);
    expect(Math.round(netCashFlow!.width), `${width}px`).toBe(Math.round(netWorth!.width));
    expect(Math.round(netWorth!.x + netWorth!.width), `${width}px`).toBe(
      Math.round(netCashFlow!.x),
    );
    expect(netWorth!.y + netWorth!.height, `${width}px`).toBeLessThan(statement.y);
  }
  expect(await tiles[1]!.evaluate((node) => getComputedStyle(node).borderLeftWidth)).toBe('1px');
  for (const tile of tiles) {
    expect(await tile.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(
      'rgba(0, 0, 0, 0)',
    );
  }

  // Net cash flow opens its Drill-down: today's salary and today's groceries, every flow.
  await page.setViewportSize({ width: 1280, height: 900 });
  await amountOf(1).click();
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  const drilled = page.getByRole('table', { name: 'Drill-down Transactions' });
  await expect(drilled.getByText(description)).toBeVisible();
  await expect(drilled.getByText(grocery)).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=rolling-12-months$/);

  // Net worth stays today's whatever the Period, and opens the Accounts as of today.
  await page.goto('/analytics?period=this-year-and-last-4');
  await expect(tiles[0]!.getByText('Today', { exact: true }).first()).toBeVisible();
  await expect(tiles[1]!.getByText(`Since ${Number(YEAR) - 4}`, { exact: true })).toBeVisible();
  await amountOf(0).click();
  await expect(page).toHaveURL(new RegExp(`/accounts\\?date=${swissToday()}&origin=analytics`));
  // The Accounts lead back to the page they were opened from, as a Drill-down does.
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=this-year-and-last-4$/);
});

test('keyboard focus walking back up the page never lands under the sticky header', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto('/analytics');
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.locator('main').getByRole('combobox', { name: 'Period for EUR FX rate' }).focus();

  /** Whether the focused element starts under the header; null once focus reaches the header. */
  const isHidden = () =>
    page.evaluate(() => {
      const header = document.querySelector('[data-sticky-header]')!;
      const focused = document.activeElement!;
      if (header.contains(focused)) return null;
      return focused.getBoundingClientRect().top < header.getBoundingClientRect().bottom;
    });
  // Only ends a walk that never reaches the header: the page's stops grow with the Banks and
  // Accounts earlier specs seeded.
  const MAX_STOPS = 200;
  let stops = 0;
  for (; stops < MAX_STOPS; stops += 1) {
    await page.keyboard.press('Shift+Tab');
    const hidden = await isHidden();
    if (hidden === null) break;
    expect(hidden, `stop ${stops}`).toBe(false);
  }
  expect(stops).toBeGreaterThan(10);
  expect(stops).toBeLessThan(MAX_STOPS);
});

test('however tall the aside grows with its Banks, the spending insight stays within a window', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/analytics');
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await page.addStyleTag({ content: 'main aside { min-height: 3000px }' });
  const bars = page.getByTestId('spending-bars');
  // A bar taller than the window could not clear the sticky header when focused.
  await expect.poll(async () => (await bars.boundingBox())!.height).toBeLessThanOrEqual(480);
});

test("a Key figure's change line opens both stretches of days, and Net worth's the Accounts then", async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);
  // Transactions since 2021, so the Comparison period is covered and flows compare (ADR-0032).
  await seedOldPurchase(suffix);
  // The day before Last 12 months starts: the last day of its Comparison period.
  const beforePeriod = addDays(ROLLING_START, -1);
  const earlier = `Analytics earlier groceries ${suffix}`;
  await withServices(async (ctx) => {
    // On the salary's own Account, lowering its balance: a new or larger Account would crowd
    // the Account balances card, which keeps only the largest.
    const account = (await listAccounts(ctx)).find(
      (candidate) => candidate.name === `Analytics account ${suffix}`,
    )!;
    const group = await createCategoryGroup(ctx, {
      name: `Earlier living ${suffix}`,
      type: 'expense',
    });
    const groceries = await createCategory(ctx, { groupId: group.id, name: 'Groceries' });
    const transaction = await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: beforePeriod,
      amountMinor: -1234_00,
      description: earlier,
    });
    await editClassification(ctx, transaction.id, { categoryId: groceries.id });
  });
  const keyFigures = region(page, 'Key figures');
  const changeOf = (name: string) =>
    keyFigures.getByRole('group', { name, exact: true }).getByRole('link', { name: / vs / });

  await page.goto('/analytics');
  // Each change shows its amount, and says it.
  for (const name of ['Net worth', 'Net cash flow']) {
    await expect(changeOf(name)).toBeVisible();
    await expect(changeOf(name)).toContainText('CHF');
    await expect(changeOf(name)).toHaveAccessibleName(/CHF/);
  }
  // Net worth's caption says "Today", so its line shows the day it is compared with.
  await expect(changeOf('Net worth')).toContainText(/vs \d{2}\.\d{2}\.\d{4}/);
  await expect(changeOf('Net cash flow')).not.toContainText(' vs ');
  // The 365 days before the Period, which end last year.
  await expect(changeOf('Net cash flow')).toHaveAccessibleName(
    new RegExp(
      `^(Up|Down|Unchanged) .*vs [\\d.]{10} – \\d{2}\\.\\d{2}\\.${beforePeriod.slice(0, 4)}`,
    ),
  );

  // Net cash flow's change opens both stretches: today's salary and the earlier groceries.
  await changeOf('Net cash flow').click();
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  const table = page.getByRole('table', { name: 'Drill-down Transactions' });
  await expect(table.getByText(description)).toBeVisible();
  await expect(table.getByText(earlier)).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=rolling-12-months$/);

  const lastMonthEnd = new Date(Date.UTC(Number(YEAR), Number(MONTH) - 1, 0))
    .toISOString()
    .slice(0, 10);
  await changeOf('Net worth').click();
  await expect(page).toHaveURL(new RegExp(`/accounts\\?date=${lastMonthEnd}&origin=analytics`));
});

test('each Key figure carries a sparkline, hidden from assistive technology, that fits its figure', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const keyFigures = region(page, 'Key figures');
  const tiles = ['Net worth', 'Net cash flow'].map((name) =>
    keyFigures.getByRole('group', { name, exact: true }),
  );
  const sparklines = keyFigures.locator('[data-sparkline]');

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/analytics');
    await expect(keyFigures).not.toHaveAttribute('aria-busy');
    await expect(sparklines).toHaveCount(2);
    for (const tile of tiles) {
      const sparkline = tile.locator('[data-sparkline]');
      await expect(sparkline).toBeVisible();
      await expect(sparkline).toHaveAttribute('aria-hidden', 'true');
      // The current interval is partial: a dashed last segment to a hollow dot.
      await expect(sparkline.locator('path[stroke-dasharray]')).toHaveCount(1);
      // Each line curves smoothly through its points.
      const dashed = await sparkline.locator('path[stroke-dasharray]').getAttribute('d');
      expect(dashed, `${width}px`).toContain(' C');
      await expect(sparkline.locator('span.bg-surface')).toHaveCount(1);
      // Its first and last interval named under it.
      await expect(sparkline.locator('span:not(.bg-surface)')).toHaveCount(2);
      // Inside its figure, dot, line and ends included, and the figure not overflowing either.
      const box = (await tile.boundingBox())!;
      for (const part of [sparkline.locator('svg'), ...(await sparkline.locator('span').all())]) {
        const inner = (await part.boundingBox())!;
        expect(inner.x, `${width}px`).toBeGreaterThanOrEqual(box.x);
        expect(inner.x + inner.width, `${width}px`).toBeLessThanOrEqual(box.x + box.width);
        expect(inner.y + inner.height, `${width}px`).toBeLessThanOrEqual(box.y + box.height);
      }
      expect(
        await tile.evaluate((node) => node.scrollWidth <= node.clientWidth),
        `${width}px`,
      ).toBe(true);
    }
  }
  // Nothing in the sparklines is in the page's accessibility tree.
  const tree = await keyFigures.ariaSnapshot();
  expect(tree).not.toMatch(/img|graphics|svg/i);
});

test('each Profit and loss row carries a sparkline from sm up, and none on a phone, where the statement adds no width for it', async ({
  page,
}) => {
  await seedSalary(Date.now());
  const statement = region(page, 'Profit and loss');
  const sparklines = statement.locator('tbody [data-sparkline]');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/analytics');
  await expect(statement).not.toHaveAttribute('aria-busy');
  const rowCount = await statement.locator('tbody tr').count();
  await expect(sparklines).toHaveCount(rowCount);
  for (const sparkline of await sparklines.all()) {
    await expect(sparkline).toBeVisible();
    await expect(sparkline).toHaveAttribute('aria-hidden', 'true');
    // The current interval runs: a dashed segment into it.
    await expect(sparkline.locator('path[stroke-dasharray]')).toHaveCount(1);
  }

  await page.setViewportSize({ width: 390, height: 900 });
  for (const sparkline of await sparklines.all()) await expect(sparkline).toBeHidden();
  // Nor the Comparison period's amounts: each row's change stays inside the screen instead,
  // and the statement needs no sideways scroll.
  const income = statement
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: /^Income/ }) });
  // The row's last cell: its change when the data reaches the Comparison period, else its amount.
  await expect(income.getByRole('cell').last()).toBeInViewport({ ratio: 1 });
  expect(
    await statement
      .locator('.overflow-x-auto')
      .evaluate((box) => box.scrollWidth <= box.clientWidth),
  ).toBe(true);
});

test('Recent transactions and Account balances by Bank stay the same whatever the Period and open their pages', async ({
  page,
}) => {
  const { description, bank } = await seedSalary(Date.now());
  const recent = region(page, 'Recent transactions');
  const balances = region(page, 'Account balances in CHF');
  // Its Bank's one Account: the opening 1'000.00 and today's salary of 4'321.00.
  const balance = balances.getByRole('link', {
    name: new RegExp(`^${bank} 1 Account.*5\\D?321`),
  });

  for (const period of ['rolling-24-months', 'this-year-and-last-1', 'this-year-and-last-4']) {
    await page.goto(`/analytics?period=${period}`);
    await expect(recent.getByRole('link', { name: new RegExp(description) })).toBeVisible();
    await expect(balance).toBeVisible();
  }

  await recent.getByRole('link', { name: new RegExp(description) }).click();
  await expect(page).toHaveURL(/\/transactions\/[0-9a-f-]{36}/);

  await page.goto('/analytics');
  await balance.click();
  await expect(page).toHaveURL(/\/banks\?bank=[0-9a-f-]{36}$/);
});

test('Account balances splits 3a Accounts into Locked and loan Accounts into Debt, each side closed by its subtotal, Real Estate before Debt, then Net worth', async ({
  page,
}) => {
  const bank = `Split bank ${Date.now()}`;
  const home = `Split home ${Date.now()}`;
  const policy = `Split policy ${Date.now()}`;
  const lifePolicyId = await withServices(async (ctx) => {
    const { id: realEstateId } = await createRealEstate(ctx, { name: home });
    await recordValuation(ctx, realEstateId, { date: '2021-01-01', amountMinor: 750_000_00 });
    const { id: holderId } = await createHolder(ctx, { name: `Split holder ${Date.now()}` });
    const { id: policyId } = await createLifePolicy(ctx, {
      name: policy,
      holderId,
      isTiedTo3a: true,
    });
    await recordLifePolicyValue(ctx, policyId, { date: '2021-01-01', amountMinor: 12_000_00 });
    const { id: bankId } = await createBank(ctx, { name: bank });
    const account = (name: string, kind: 'current' | '3a' | 'loan', openingBalanceMinor: number) =>
      createAccount(ctx, {
        bankId,
        kind,
        importFormat: null,
        name: `${bank} ${name}`,
        currency: 'CHF',
        openingBalanceMinor,
        openingDate: '2021-01-01',
      });
    await account('current', 'current', 2_500_00);
    await account('pillar', '3a', 40_000_00);
    await account('mortgage', 'loan', -300_000_00);
    return policyId;
  });

  try {
    await page.goto('/analytics');
    const balances = region(page, 'Account balances in CHF');
    // The Bank stands on every side, each with only that side's Account.
    await expect(
      balances
        .getByRole('list', { name: 'Liquid assets' })
        .getByRole('link', { name: new RegExp(`^${bank} 1 Account.*2\\D?500`) }),
    ).toBeVisible();
    await expect(
      balances
        .getByRole('list', { name: 'Locked' })
        .getByRole('link', { name: new RegExp(`^${bank} 1 Account.*40\\D?000`) }),
    ).toBeVisible();
    // A Life policy tied to 3a is Locked too, named as what it is, never counted as an Account.
    await expect(
      balances
        .getByRole('list', { name: 'Locked' })
        .getByRole('link', { name: new RegExp(`^${policy} Life policy.*12\\D?000`) }),
    ).toHaveAttribute('href', /^\/accounts\/pension\/life-policies\/[0-9a-f-]{36}$/);
    await expect(
      balances
        .getByRole('list', { name: 'Debt' })
        .getByRole('link', { name: new RegExp(`^${bank} 1 Account.*300\\D?000`) }),
    ).toBeVisible();
    // Real Estate stands before Debt, each opening its page, never counted as an Account.
    await expect(
      balances
        .getByRole('list', { name: 'Real Estate' })
        .getByRole('link', { name: new RegExp(`^${home}.*750\\D?000`) }),
    ).toHaveAttribute('href', /^\/mortgages\/real-estate\/[0-9a-f-]{36}$/);
    // A side with several rows is headed by its subtotal; one row is its own.
    for (const side of ['Liquid assets', 'Locked', 'Real Estate', 'Debt']) {
      const rows = await balances
        .getByRole('list', { name: side, exact: true })
        .getByRole('listitem')
        .count();
      await expect(balances.getByText(`${side} subtotal`)).toHaveCount(rows > 1 ? 1 : 0);
    }
    await expect(
      balances.getByRole('link', {
        name: /^Net worth · \d+ Accounts · \d+ Real Estate · \d+ Life polic/,
      }),
    ).toHaveAttribute('href', '/banks');
  } finally {
    // Its value is old, so it would need attention: later specs never see it.
    await withServices((ctx) => deleteLifePolicy(ctx, lifePolicyId));
  }
});

test('the Valuation effect tells Real Estate and Life policies apart when both moved, each opening its page', async ({
  page,
}) => {
  const stamp = Date.now();
  const seeded = await withServices(async (ctx) => {
    const { id: realEstateId } = await createRealEstate(ctx, { name: `Effect home ${stamp}` });
    await recordValuation(ctx, realEstateId, { date: TODAY, amountMinor: 750_000_00 });
    const { id: holderId } = await createHolder(ctx, { name: `Effect holder ${stamp}` });
    const { id: lifePolicyId } = await createLifePolicy(ctx, {
      name: `Effect policy ${stamp}`,
      holderId,
      isTiedTo3a: false,
    });
    await recordLifePolicyValue(ctx, lifePolicyId, { date: TODAY, amountMinor: 12_000_00 });
    return { realEstateId, lifePolicyId };
  });

  try {
    await page.goto('/analytics');
    const statement = region(page, 'Profit and loss');
    const row = statement.getByRole('rowheader', { name: /Valuation effect/ });
    await expect(row.getByRole('link', { name: /^Real Estate .*\d/ })).toHaveAttribute(
      'href',
      /^\/mortgages(#real-estate|\/real-estate\/[0-9a-f-]{36})$/,
    );
    await expect(
      statement.getByText('what new values of Real Estate and Life policies did to Net worth.'),
    ).toBeVisible();
    await row.getByRole('link', { name: /^Life policies .*12\D?000/ }).click();
    await expect(page).toHaveURL(/\/accounts\/pension$/);
  } finally {
    await withServices(async (ctx) => {
      await deleteLifePolicy(ctx, seeded.lifePolicyId);
      await deleteRealEstate(ctx, seeded.realEstateId);
    });
  }
});

test('Recent transactions says which way each row moved money, a Transfer on both its sides, and View all opens the Transactions', async ({
  page,
}) => {
  const rows = await seedDirections(Date.now());

  await page.goto('/analytics');
  await expectDirections(page, rows);

  await region(page, 'Recent transactions').getByRole('link', { name: 'View all' }).click();
  await expect(page).toHaveURL(/\/transactions$/);
});

test('Income by Category is a ring with what was received in its hole, beside Spending by Category, a row opening its Drill-down', async ({
  page,
}) => {
  const { description } = await seedSalary(Date.now());

  await page.goto('/analytics?period=this-year-and-last-1');
  const section = region(page, 'Income by Category');
  const received = section.getByTestId('ring').getByRole('link', { name: /^Received/ });
  await expect(received).toHaveAttribute('href', /^\/drill\?.*origin=analytics/);
  await expect(received).toHaveText(/^ReceivedCHF [\d']+$/);

  await received.click();
  await expect(
    page
      .getByRole('table', { name: 'Drill-down Transactions' })
      .getByText(description, { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=this-year-and-last-1$/);
});

test('Spending by Category is a ring with its total in the hole, each Category listed with its share, a row opening its Drill-down', async ({
  page,
}) => {
  const suffix = Date.now();
  const { description, group } = await seedPurchase(suffix);
  await seedOldPurchase(suffix, `Spending account ${suffix}`);

  await page.goto('/analytics?period=this-year-and-last-1');
  const section = region(page, 'Spending by Category');
  const ring = section.getByTestId('ring');
  await expect(ring).toBeVisible();
  // The total in the hole, named Spent and read positive as the statement's Expense is, opening
  // all spending in the Period.
  const spent = ring.getByRole('link', { name: /^Spent/ });
  await expect(spent).toHaveAttribute('href', /^\/drill\?.*origin=analytics/);
  await expect(spent).toHaveText(/^SpentCHF [\d']+$/);
  // No more ranking facts over the Period's intervals.
  await expect(section.getByText(/^(Heaviest|Lightest) quarter: |^Quarterly average$/)).toHaveCount(
    0,
  );

  // Every part listed with its share (a dash where a stretch has none), this test's Furniture among them.
  const rows = section.getByTestId('ring-list').getByRole('listitem');
  expect(await rows.count()).toBeGreaterThan(0);
  for (const row of await rows.all()) await expect(row).toHaveText(/((<1|\d+)%|–)$/);
  const furniture = section.getByRole('link', { name: new RegExp(`^${group} › Furniture`) });
  await expect(furniture).toHaveText(/(<1|\d+)%/);

  await furniture.click();
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  await expect(
    page
      .getByRole('table', { name: 'Drill-down Transactions' })
      .getByText(description, { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=this-year-and-last-1$/);
});

/** A classified expense on seedSalary's Account in 2022, after seedOldPurchase's 2021. */
async function seedClassifiedOldExpense(suffix: number): Promise<void> {
  await withServices(async (ctx) => {
    const account = (await listAccounts(ctx)).find(
      (item) => item.name === `Analytics account ${suffix}`,
    );
    const group = await createCategoryGroup(ctx, { name: `Old ${suffix}`, type: 'expense' });
    const rent = await createCategory(ctx, { groupId: group.id, name: 'Rent' });
    const transaction = await createManualTransaction(ctx, {
      accountId: account!.id,
      bookingDate: '2022-03-01',
      amountMinor: -300_00,
      description: `Analytics old rent ${suffix}`,
    });
    await editClassification(ctx, transaction.id, { categoryId: rent.id });
  });
}

test('Profit per interval stands across the page under Income vs. expense, its table whole, its Profit read across the complete intervals under it', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  // The first Transaction in 2021, so All time's 2022 is a complete year.
  await seedOldPurchase(suffix);
  await seedClassifiedOldExpense(suffix);
  const card = region(page, 'Profit per interval');
  const facts = card.getByRole('definition');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/analytics');
  await expect(heatmap(page, 'Profit per interval')).toBeVisible();
  // The best and weakest complete month and their average; the running month is never ranked.
  await expect(card.getByText(/^Best month: /)).toBeVisible();
  await expect(card.getByText(/^Weakest month: /)).toBeVisible();
  await expect(card.getByText('Monthly average', { exact: true })).toBeVisible();
  await expect(card.getByText(new RegExp(`month: ${CURRENT_MONTH}$`))).toHaveCount(0);
  await expect(facts).toHaveCount(3);

  // Under Income vs. expense, as wide as the Key figures: the page's whole width, so Last 12
  // months' table shows every month without scrolling.
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  const flowBox = (await region(page, 'Income vs. expense').boundingBox())!;
  const cardBox = (await card.boundingBox())!;
  const pageBox = (await region(page, 'Key figures').boundingBox())!;
  expect(cardBox.y).toBeGreaterThan(flowBox.y + flowBox.height);
  expect(cardBox.x).toBe(pageBox.x);
  expect(Math.round(cardBox.width)).toBe(Math.round(pageBox.width));
  const table = heatmap(page, 'Profit per interval').locator('xpath=..');
  expect(await table.evaluate((figure) => figure.scrollWidth <= figure.clientWidth)).toBe(true);
  // A Period with nothing booked to Capital has no Capital row.
  await expect(
    heatmap(page, 'Profit per interval').getByRole('rowheader', { name: 'Capital', exact: true }),
  ).toHaveCount(0);

  // By quarter, it speaks of quarters.
  await page.goto(`/analytics?period=${QUARTERLY_PRESET}`);
  await expect(card.getByText(/^Best quarter: /)).toBeVisible();
  await expect(card.getByText('Quarterly average', { exact: true })).toBeVisible();

  // Over All time, by year: 2022, complete, holds the old rent, so a ranked year opens its
  // Drill-down, back to the Period (a year with nothing booked counts as zero, with no link).
  await page.goto('/analytics?period=all-time');
  await expect(card.getByText('Yearly average', { exact: true })).toBeVisible();
  await facts.getByRole('link').first().click();
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=all-time$/);
});

/** An amount as the page writes it ("CHF 4'234", "CHF -87.00") as a number of francs. */
const francs = (text: string): number => Number(text.replace(/[^\d.-]/g, ''));

test("Income vs. expense draws the Period day by day as running totals, and a day's income or expense opens the Transactions that sum to it", async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedGrocery(suffix);
  await seedOldPurchase(suffix);
  const card = region(page, 'Income vs. expense');
  const plot = card.getByRole('group', { name: /^Income and expense, \d+ points from / });
  // What the plot says of its active point, for assistive technology.
  const active = card.locator('p[aria-live="polite"]');
  const figuresOf = async () => {
    const [, income, expense] = /Income (.+), Expense (.+), Profit /.exec(
      await active.innerText(),
    )!;
    return { income: francs(income!), expense: francs(expense!) };
  };
  const status = page.getByRole('status');
  const drillTotal = async () => Math.round(francs((await status.innerText()).split('total ')[1]!));

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/analytics');
  // Always by day: one point per day of Last 12 months, today to date.
  const days = (Date.parse(TODAY) - Date.parse(ROLLING_START)) / 86_400_000 + 1;
  await expect(plot).toHaveAccessibleName(
    // Its days are full dates, written as Settings does.
    new RegExp(
      `^Income and expense, ${days} points from \\d{2}\\.\\d{2}\\.\\d{4} to \\d{2}\\.\\d{2}\\.\\d{4} to date\\.`,
    ),
  );
  // No sentence over its lead figure, only the legend.
  await expect(card.getByText('Profit', { exact: true })).toHaveCount(0);
  // Each area and each line runs straight through every point, so a salary shows as a step.
  // The plot's own paths, not the Card Period's calendar icon beside the title.
  const marks = card.getByRole('figure').locator('svg path');
  expect(await marks.count()).toBeGreaterThanOrEqual(4);
  for (const d of await marks.evaluateAll((paths) => paths.map((p) => p.getAttribute('d')!))) {
    expect(d).not.toContain('C');
  }
  // Round values are written at the plot's left, zero among them.
  await expect(card.getByTestId('plot-ticks').getByText('0', { exact: true })).toBeVisible();
  await expect(card.getByRole('term')).toHaveCount(0);
  await expect(card.locator('figcaption')).toHaveCount(0);
  const periodBox = (await card.getByTestId('card-period').boundingBox())!;
  for (const series of ['Income', 'Expense']) {
    const swatch = card.getByText(series, { exact: true });
    await expect(swatch).toBeVisible();
    expect((await swatch.boundingBox())!.y).toBeGreaterThan(periodBox.y);
  }
  const plotTop = (await plot.boundingBox())!.y;
  expect((await card.getByText('Expense', { exact: true }).boundingBox())!.y).toBeLessThan(plotTop);
  // No lead under its title: its legend alone.
  await expect(card.getByTestId('card-lead')).toHaveCount(0);

  // Under Profit and loss and Spending by Category, half the page beside Capital movements.
  const statement = region(page, 'Profit and loss');
  await expect(statement).not.toHaveAttribute('aria-busy', 'true');
  const cardBox = (await card.boundingBox())!;
  const statementBox = (await statement.boundingBox())!;
  const spendingBox = (await region(page, 'Spending by Category').boundingBox())!;
  expect(cardBox.x).toBe(statementBox.x);
  const rateBox = (await region(page, 'EUR FX rate').boundingBox())!;
  expect(cardBox.x + cardBox.width).toBeLessThan(rateBox.x);
  expect(Math.round(cardBox.width)).toBe(Math.round(rateBox.width));
  // Its plot keeps a readable height even when the Card beside it is a short one.
  expect((await plot.boundingBox())!.height).toBeGreaterThan(200);
  expect(statementBox.y + statementBox.height).toBeLessThan(spendingBox.y);
  expect(spendingBox.y + spendingBox.height).toBeLessThan(cardBox.y);

  // Hovering a day shows its running figures; clicking near the top of the plot, above the
  // lower line, opens the higher area's column through that day, which sums to its point. The
  // days are less than a pixel apart: the last whole pixel (below the rounded corner) is today,
  // and the click stays where the hover was.
  await plot.scrollIntoViewIfNeeded();
  const box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width - 0.4, box.y + 10);
  await expect(active).toHaveText(/ to date: Income .+, Expense .+, Profit /);
  const hovered = await figuresOf();
  const isIncomeHigher = hovered.income >= hovered.expense;
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).toHaveURL(
    new RegExp(`/drill\\?.*rowThrough=.*column=${isIncomeHigher ? 'income' : 'expense'}`),
  );
  await expect(status).toHaveText(/Transactions?, total CHF /);
  expect(await drillTotal()).toBe(isIncomeHigher ? hovered.income : -hovered.expense);
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=rolling-12-months$/);

  // The keyboard reaches today's point: what was kept so far.
  await plot.focus();
  await plot.press('End');
  await expect(active).toHaveText(/ to date: Income .+, Expense .+, Profit /);
  // Enter moves to its figures, one link per column: Expense opens what went out through it.
  const today = await figuresOf();
  await plot.press('Enter');
  await expect(card.getByRole('link', { name: /^Income, .+ to date: / })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(card.getByRole('link', { name: /^Expense, .+ to date: / })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/drill\?.*rowThrough=.*column=expense/);
  await expect(status).toHaveText(/Transactions?, total CHF /);
  // Expense is negative in the Drill-down: the point is what went out.
  expect(await drillTotal()).toBe(-today.expense);
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=rolling-12-months$/);
});

/**
 * An Analytics section by its name; Spending insights, once it has an insight, is named by its
 * headline instead.
 */
function section(page: Page, name: string): Locator {
  return name === 'Spending insights'
    ? region(page, name).or(page.locator('section[aria-labelledby="overview-insight"]'))
    : region(page, name);
}

/** The spine: Profit and loss, then the quiet insight under it. */
const ANALYTICS_SPINE = ['Profit and loss', 'Spending insights'];
/** The aside beside the spine: what stands today, whatever the Period. */
const ANALYTICS_ASIDE = ['Recent transactions', 'Account balances in CHF'];
/** Under both, the page's full width: pairs of Cards, left to right. */
const ANALYTICS_CARD_ROWS = [
  ['Income by Category', 'Spending by Category'],
  ['Income vs. expense', 'EUR FX rate'],
];
/** Then the Cards across the whole page, one above the other. */
const ANALYTICS_STACKED_CARDS = ['Profit per interval', 'Capital movements'];

test('on a wide screen Profit and loss is the spine, two thirds wide with the insight under it, what stands today in the last third beside it, and the Cards across the page under both; one column on a phone', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedGrocery(suffix);
  const names = [
    ...ANALYTICS_SPINE,
    ...ANALYTICS_ASIDE,
    ...ANALYTICS_CARD_ROWS.flat(),
    ...ANALYTICS_STACKED_CARDS,
  ];
  const boxes = async () => {
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    const all = await Promise.all(
      names.map(async (name) => [name, (await section(page, name).boundingBox())!] as const),
    );
    return new Map(all);
  };

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/analytics');
  const wide = await boxes();
  const main = (await page.getByRole('main').boundingBox())!;
  const statement = wide.get('Profit and loss')!;
  // The statement: on the page itself, no tile, about two thirds of the width.
  expect(
    await section(page, 'Profit and loss').evaluate(
      (node) => getComputedStyle(node).backgroundColor,
    ),
  ).toBe('rgba(0, 0, 0, 0)');
  expect(statement.width).toBeGreaterThan(main.width * 0.6);
  expect(statement.width).toBeLessThan(main.width * 0.7);

  // The insight: under the statement, as wide as it, a tile on the spine.
  const insight = wide.get('Spending insights')!;
  expect(insight.x).toBe(statement.x);
  expect(Math.round(insight.width)).toBe(Math.round(statement.width));
  expect(insight.y).toBeGreaterThan(statement.y + statement.height);

  // The aside: from the statement's top, in the last third, right of the statement: Recent
  // transactions, then Account balances under it, as wide.
  const recent = wide.get('Recent transactions')!;
  const balances = wide.get('Account balances in CHF')!;
  expect(recent.y).toBe(statement.y);
  expect(recent.x).toBeGreaterThan(statement.x + statement.width);
  expect(balances.x).toBe(recent.x);
  expect(Math.round(balances.width)).toBe(Math.round(recent.width));
  expect(balances.y).toBeGreaterThan(recent.y + recent.height);
  const pageRight = recent.x + recent.width;

  // The Cards: under both columns, across the whole page, a pair then the rest.
  let rowBottom = Math.max(insight.y + insight.height, balances.y + balances.height);
  for (const row of ANALYTICS_CARD_ROWS) {
    const [left, right] = row.map((name) => wide.get(name)!);
    expect(left!.x, row[0]).toBe(statement.x);
    expect(right!.y, row[1]).toBe(left!.y);
    expect(Math.round(right!.height), row[1]).toBe(Math.round(left!.height));
    expect(Math.round(right!.width), row[1]).toBe(Math.round(left!.width));
    expect(left!.x + left!.width, row[1]).toBeLessThan(right!.x);
    expect(Math.round(right!.x + right!.width), row[1]).toBe(Math.round(pageRight));
    expect(left!.y, row[0]).toBeGreaterThan(rowBottom);
    rowBottom = left!.y + left!.height;
  }
  for (const name of ANALYTICS_STACKED_CARDS) {
    const box = wide.get(name)!;
    expect(box.x, name).toBe(statement.x);
    expect(Math.round(box.x + box.width), name).toBe(Math.round(pageRight));
    expect(box.y, name).toBeGreaterThan(rowBottom);
    rowBottom = box.y + box.height;
  }

  // One column on a phone: the statement, the insight, the aside, then the Cards.
  await page.setViewportSize({ width: 390, height: 900 });
  const narrow = await boxes();
  for (const [i, name] of names.slice(1).entries()) {
    const box = narrow.get(name)!;
    const above = narrow.get(names[i]!)!;
    expect(box.x, name).toBe(above.x);
    expect(above.y + above.height, name).toBeLessThan(box.y);
  }
});

/**
 * Stores EUR rates on the given days, as the app does (`backfillRates`, the ECB stubbed), and
 * returns how to put the FX rates back: later specs expect the rates they seed to be the newest.
 */
async function seedEurRates(
  rates: readonly (readonly [string, string])[],
): Promise<RestoreFxRates> {
  const byDate = new Map(rates);
  const ecb: EcbRateSource = {
    async fetchReferenceRates({ from, to }) {
      return [...byDate]
        .filter(([date]) => date >= from && date <= to)
        .map(([date, chfPerEur]) => ({ date, perEur: { CHF: chfPerEur } }));
    },
  };
  const dates = [...byDate.keys()].sort();
  return withServices(async (ctx) => {
    const restore = await keepFxRates(ctx, dates[0]!);
    await backfillRates(ctx, ecb, { from: dates[0]!, to: dates.at(-1)! });
    return restore;
  });
}

/** An ISO date as the E2E user's display settings write it: dd.mm.yyyy. */
const displayDate = (iso: string) => iso.split('-').reverse().join('.');

test('the EUR FX rate stands beside Income vs. expense, its rates linking nowhere, and Capital movements last in Breakdown', async ({
  page,
}) => {
  // Transactions from 2021, so the Period reads from the start its preset gives.
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const today = swissToday();
  const [first, middle, newest] = [-20, -10, -3].map((days) => addDays(today, days));
  const restore = await seedEurRates([
    [first!, '0.94'],
    [middle!, '0.9350'],
    [newest!, '0.9306'],
  ]);
  try {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/analytics');
    const group = region(page, 'Breakdown');
    await expect(group.getByRole('heading', { level: 3 }).last()).toHaveText('Capital movements');
    const rateCard = region(page, 'EUR FX rate');
    await expect(rateCard.getByText('CHF per 1 EUR', { exact: true })).toBeVisible();
    const figures = rateCard.getByRole('definition');
    // No rate is in effect on the Period's first day: the start is the first in it, dated.
    await expect(figures).toHaveText([
      '0.9400',
      `as of ${displayDate(first!)}`,
      '0.9306',
      `as of ${displayDate(newest!)}`,
      '-1.0%',
    ]);
    await expect(rateCard.getByTestId('rate-line').getByRole('img')).toHaveAccessibleName(
      /^CHF per 1 EUR from .*: 0\.9400 to 0\.9306, over 3 publication days$/,
    );
    // No Transaction stands behind a rate: nothing on the Card opens a Drill-down.
    await expect(rateCard.getByRole('link')).toHaveCount(0);
    // Neutral: neither income's nor expense's colour.
    await expect(figures.last()).not.toHaveClass(/text-(positive|negative)/);

    // Beside Income vs. expense, level and as wide, once every section has arrived.
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    const box = async (name: string) => (await region(page, name).boundingBox())!;
    const [rate, flow] = await Promise.all(['EUR FX rate', 'Income vs. expense'].map(box));
    expect(rate!.y).toBe(flow!.y);
    expect(rate!.x).toBeGreaterThan(flow!.x + flow!.width);
    expect(Math.round(rate!.width)).toBe(Math.round(flow!.width));
    // Its line takes the height the pair gives the Card: only the dates and the inset stand under it.
    const line = (await rateCard.getByTestId('rate-line').boundingBox())!;
    expect(rate!.y + rate!.height - (line.y + line.height)).toBeLessThanOrEqual(48);

    // Under it on a phone.
    await page.setViewportSize({ width: 390, height: 900 });
    const [narrowRate, narrowFlow] = await Promise.all(
      ['EUR FX rate', 'Income vs. expense'].map(box),
    );
    expect(narrowRate!.x).toBe(narrowFlow!.x);
    expect(narrowRate!.y).toBeGreaterThan(narrowFlow!.y + narrowFlow!.height);
  } finally {
    await withServices(restore);
  }
});

/** The Accounts page's notice on Stale FX rates, word for word. */
async function accountsStaleNotice(page: Page): Promise<string> {
  await page.goto('/accounts');
  const notice = page.getByRole('status').filter({ hasText: 'FX rates are stale' });
  await expect(notice).toBeVisible();
  return (await notice.textContent())!.trim();
}

test("the EUR FX rate says why the FX rates are Stale, in the Accounts page's words, linking there", async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const today = swissToday();
  const restore = await seedEurRates([
    [addDays(today, -10), '0.94'],
    [addDays(today, -3), '0.9306'],
  ]);
  try {
    // The newest rate is recent, but no fetch has succeeded for three days.
    await withServices((ctx) =>
      ctx.db.query(`UPDATE fx_fetch_status SET last_success_at = now() - interval '3 days'`),
    );
    const accountsNotice = await accountsStaleNotice(page);
    expect(accountsNotice).toBe(
      'FX rates are stale: FX rates were last fetched more than 48 hours ago. CHF values may be out of date.',
    );
    await page.goto('/analytics');
    const rateCard = region(page, 'EUR FX rate');
    await expect(rateCard.getByRole('status')).toHaveText(`${accountsNotice} Go to Accounts`);
    await expect(rateCard.getByRole('link')).toHaveText(['Go to Accounts']);
    await rateCard.getByRole('link', { name: 'Go to Accounts' }).click();
    await expect(page).toHaveURL(/\/accounts$/);
  } finally {
    await withServices(restore);
  }
});

test('with no FX rate stored the EUR FX rate says so over its own Period, under why the FX rates are Stale', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const restore = await setAsideEurRates();
  try {
    const accountsNotice = await accountsStaleNotice(page);
    await page.goto('/analytics');
    const rateCard = region(page, 'EUR FX rate');
    await expect(rateCard.getByRole('status')).toHaveText(`${accountsNotice} Go to Accounts`);
    await expect(rateCard.getByText(/^No FX rate stored/)).toHaveText(
      'No FX rate stored in this Period. Go to Accounts',
    );

    // Pinned, it names its own Period, as other Cards' empty lines do.
    await page.goto('/analytics?eur-fx-rate=year-to-date');
    await expect(rateCard.getByText(/^No FX rate stored/)).toHaveText(
      'No FX rate stored in the year to date. Go to Accounts',
    );
    await expect(rateCard.getByRole('status')).toHaveText(`${accountsNotice} Go to Accounts`);
  } finally {
    await withServices(restore);
  }
});

/** Seeds three EUR rates, 20, 10 and 3 days back, and opens Analytics on the EUR FX rate Card. */
async function openRateCard(page: Page) {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const today = swissToday();
  const days = [-20, -10, -3].map((offset) => addDays(today, offset));
  const restore = await seedEurRates([
    [days[0]!, '0.94'],
    [days[1]!, '0.9350'],
    [days[2]!, '0.9306'],
  ]);
  await page.goto('/analytics');
  const rateCard = region(page, 'EUR FX rate');
  const plot = rateCard.getByRole('group', { name: /^EUR FX rate line, 3 publication days\./ });
  // Sections still arriving move the line under a pointer placed from its box.
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  await plot.scrollIntoViewIfNeeded();
  await hydrated(plot);
  return {
    days: days.map(displayDate),
    rateCard,
    plot,
    // What the line says of its picked point, for assistive technology.
    announced: rateCard.locator('p[aria-live="polite"]'),
    restore,
  };
}

test("the EUR FX rate's line reads out the date and rate of the point nearest the mouse, and of each point the arrow keys step to", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { days, rateCard, plot, announced, restore } = await openRateCard(page);
  const said = (i: number, rate: string) => `${days[i]}: ${rate} CHF per 1 EUR`;
  try {
    // Nothing is picked at rest.
    await expect(announced).toHaveText('');
    const box = (await plot.boundingBox())!;
    // Left of the first rate, the nearest point is still the first.
    await page.mouse.move(box.x + 4, box.y + box.height / 2);
    await expect(announced).toHaveText(said(0, '0.9400'));
    await expect(rateCard.getByText(days[0]!, { exact: true })).toBeVisible();
    // At the right edge (today), the newest.
    await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2);
    await expect(announced).toHaveText(said(2, '0.9306'));
    await expect(rateCard.getByText(days[2]!, { exact: true })).toBeVisible();
    // Leaving the line drops the readout.
    await page.mouse.move(box.x + box.width / 2, box.y - 60);
    await expect(announced).toHaveText('');

    // From the keyboard: focus picks the newest, the arrow keys step a point at a time.
    await plot.focus();
    await expect(announced).toHaveText(said(2, '0.9306'));
    await plot.press('ArrowLeft');
    await expect(announced).toHaveText(said(1, '0.9350'));
    await expect(rateCard.getByText(days[1]!, { exact: true })).toBeVisible();
    await plot.press('ArrowLeft');
    await expect(announced).toHaveText(said(0, '0.9400'));
    await plot.press('ArrowLeft');
    await expect(announced).toHaveText(said(0, '0.9400'));
    await plot.press('End');
    await expect(announced).toHaveText(said(2, '0.9306'));
    await plot.press('Home');
    await expect(announced).toHaveText(said(0, '0.9400'));
    // Its figures and line keep their text equivalent beside the control.
    await expect(rateCard.getByRole('definition').first()).toHaveText('0.9400');
    await expect(rateCard.getByTestId('rate-line').getByRole('img')).toHaveAccessibleName(
      /^CHF per 1 EUR from .*: 0\.9400 to 0\.9306, over 3 publication days$/,
    );
  } finally {
    await withServices(restore);
  }
});

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("touching the EUR FX rate's line reads out the date and rate of the point under the finger", async ({
    page,
  }) => {
    const { days, rateCard, plot, announced, restore } = await openRateCard(page);
    try {
      const box = (await plot.boundingBox())!;
      await plot.tap({ position: { x: box.width - 1, y: box.height / 2 } });
      await expect(announced).toHaveText(`${days[2]}: 0.9306 CHF per 1 EUR`);
      await expect(rateCard.getByText(days[2]!, { exact: true })).toBeVisible();
      await plot.tap({ position: { x: 2, y: box.height / 2 } });
      await expect(announced).toHaveText(`${days[0]}: 0.9400 CHF per 1 EUR`);
    } finally {
      await withServices(restore);
    }
  });
});

/**
 * A lock on the stored FX rates while `run` runs: every query reading them waits on it, the app
 * shell's FX status among them, so Analytics holds on its skeleton (./(overview)/loading.tsx),
 * which draws each section's own placeholder.
 */
async function whileRatesLocked(run: () => Promise<void>): Promise<void> {
  await whileTableLocked('fx_rate', run);
}

for (const width of [1440, 390]) {
  test(`at ${width}px the EUR FX rate's placeholder holds its place at its size, so nothing moves when it arrives`, async ({
    page,
  }) => {
    const suffix = Date.now();
    await seedSalary(suffix);
    await seedOldPurchase(suffix);
    const today = swissToday();
    const restore = await seedEurRates([
      [addDays(today, -20), '0.94'],
      [addDays(today, -3), '0.9306'],
    ]);
    const height = async (of: Locator) => (await of.boundingBox())!.height;
    try {
      await page.setViewportSize({ width, height: 900 });
      let waitingHeight = 0;
      await whileRatesLocked(async () => {
        await page.goto('/analytics', { waitUntil: 'commit' });
        const placeholder = cardPlaceholder(page, 'EUR FX rate');
        await expect(placeholder).toBeVisible();
        waitingHeight = await height(placeholder);
      });
      const loaded = card(page, 'EUR FX rate');
      await expect(loaded.getByRole('definition').first()).toHaveText('0.9400');
      expect(Math.abs((await height(loaded)) - waitingHeight)).toBeLessThanOrEqual(4);
    } finally {
      await withServices(restore);
    }
  });
}

/** An Account in a Currency the E2E database has no FX rate for, with an expense booked today. */
async function seedUnconverted(suffix: number): Promise<void> {
  await withServices(async (ctx) => {
    const bank = await createBank(ctx, { name: `Unconverted bank ${suffix}` });
    const account = await createAccount(ctx, {
      bankId: bank.id,
      kind: 'current',
      importFormat: null,
      name: `Unconverted account ${suffix}`,
      currency: 'ISK',
      openingBalanceMinor: 50_000_00,
      openingDate: '2021-01-01',
    });
    const group = await createCategoryGroup(ctx, { name: `Abroad ${suffix}`, type: 'expense' });
    const category = await createCategory(ctx, { groupId: group.id, name: 'Travel' });
    const transaction = await createManualTransaction(ctx, {
      accountId: account.id,
      bookingDate: swissToday(),
      amountMinor: -1_234_00,
      description: `Unconverted purchase ${suffix}`,
    });
    await editClassification(ctx, transaction.id, { categoryId: category.id });
  });
}

test('every section with figures left out for want of an FX rate says so', async ({ page }) => {
  const suffix = Date.now();
  // Converted figures beside the left-out ones, over a Period reaching back to its start.
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  await seedUnconverted(suffix);
  await page.goto('/analytics');
  const notes = page.getByText(/left out: no FX rate yet to convert (it|them) to CHF\./);
  const keyFigures = region(page, 'Key figures');
  const keyFigureNote = (name: string) =>
    keyFigures
      .getByRole('group', { name, exact: true })
      .getByText(/left out: no FX rate yet to convert (it|them) to CHF\./);
  // The left-out Account weighs on Net worth, its expense on Net cash flow.
  for (const name of ['Net worth', 'Net cash flow']) {
    await expect(keyFigureNote(name)).toBeVisible();
  }
  for (const name of [
    'Income vs. expense',
    'Account balances in CHF',
    'Spending by Category',
    'Profit per interval',
  ]) {
    await expect(
      region(page, name).getByText(/left out: no FX rate yet to convert (it|them) to CHF\./),
    ).toBeVisible();
  }
  // The EUR FX rate leaves nothing out: no Transaction or Account stands behind a rate.
  await expect(region(page, 'EUR FX rate')).toBeVisible();
  await expect(
    region(page, 'EUR FX rate').getByText(/left out: no FX rate yet to convert (it|them) to CHF\./),
  ).toHaveCount(0);
  // Profit and loss flags the rows it weighs on: Expense, Profit and Net cash flow, then the
  // bridge to Net worth (#421): the FX effect, which leaves the Account out, and the change in
  // Net worth, which leaves it out as Net worth does.
  const statement = region(page, 'Profit and loss');
  const statementNote = (row: string) =>
    statement
      .getByRole('rowheader', { name: new RegExp(`^${row}`) })
      .getByText(/left out: no FX rate yet to convert (it|them) to CHF\./);
  const flaggedRows = ['Expense', 'Profit', 'Net cash flow', 'FX effect', 'Change in Net worth'];
  for (const row of flaggedRows) {
    await expect(statementNote(row)).toBeVisible();
  }
  // Other balance changes shows only when not zero, which other specs' Accounts decide; shown,
  // it is flagged too.
  const otherShown = await statement
    .getByRole('rowheader', { name: /^Other balance changes/ })
    .count();
  if (otherShown > 0) await expect(statementNote('Other balance changes')).toBeVisible();
  // Spending insights too, whether it draws its insight or says why it can't yet.
  // And the two Key figures and the Profit and loss rows it weighs on.
  await expect(notes).toHaveCount(5 + 2 + flaggedRows.length + otherShown);
});

test("Profit per interval's table is one Tab stop, its figures walked with the arrow keys", async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  // Since 2021: every month of the Period is a column, and a Total follows them.
  await seedOldPurchase(suffix);
  const table = heatmap(page, 'Profit per interval');
  const focused = page.locator(':focus');

  await page.goto('/analytics');
  await expect(table).toBeVisible();
  // One of its links takes Tab; every other waits for the arrows.
  await expect(table.locator('a[tabindex="0"]')).toHaveCount(1);
  await table.locator('a[tabindex="0"]').focus();
  const row = (await focused.getAttribute('aria-label'))!.split(',')[0]!;

  // End and Home: the row's Total, then its first figure.
  await page.keyboard.press('End');
  await expect(focused).toHaveAttribute('aria-label', new RegExp(`^${row}, Total: `));
  await page.keyboard.press('Home');
  await expect(focused).toHaveAttribute('aria-label', new RegExp(`^${row}, `));
  await expect(focused).not.toHaveAttribute('aria-label', /, Total: /);
  // Down a row, in the same column.
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowDown');
  await expect(focused).toHaveAttribute('aria-label', /, Total: /);
  await expect(focused).not.toHaveAttribute('aria-label', new RegExp(`^${row}, `));
  // The last focused figure is where Tab comes back to.
  await expect(table.locator('a[tabindex="0"]')).toHaveAttribute('aria-label', /, Total: /);

  // Tab leaves the table for the next control.
  await page.keyboard.press('Tab');
  await expect(table.locator(':focus')).toHaveCount(0);
});

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the page's controls offer a 44px target, the table's and the bars' figures at least 24px", async ({
    page,
  }) => {
    await seedSalary(Date.now());
    await page.goto('/analytics');
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);

    // What a finger hits: the control's box, or its larger invisible hit area (`touch-target`).
    const targets = await page.evaluate(() =>
      [...document.querySelectorAll('main a[href], main button, main select')]
        .filter((element) => element.getClientRects().length > 0)
        .map((element) => {
          const box = element.getBoundingClientRect();
          const after = getComputedStyle(element, '::after');
          const hasArea = after.content !== 'none' && after.position === 'absolute';
          return {
            name: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim(),
            isDense: element.closest('table, [data-testid="spending-bars"]') !== null,
            width: Math.max(box.width, hasArea ? parseFloat(after.width) : 0),
            height: Math.max(box.height, hasArea ? parseFloat(after.height) : 0),
          };
        }),
    );
    for (const target of targets) {
      const least = target.isDense ? 24 : 44;
      expect(Math.round(target.width), target.name).toBeGreaterThanOrEqual(least);
      expect(Math.round(target.height), target.name).toBeGreaterThanOrEqual(least);
    }
  });
});

test('picking a Period shows it chosen at once and holds the page as pending until the new Period arrives', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto('/analytics');
  const region = page.getByTestId('period-region');
  await expect(region).not.toHaveAttribute('aria-busy', 'true');

  // Hold the new Period's page until the pending state has been seen.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/analytics\?period=rolling-24-months/, async (route) => {
    await held;
    await route.continue();
  });
  const twoYears = periodControl(page).getByRole('link', { name: /^24M, / });
  await twoYears.click();

  await expect(twoYears).toHaveAttribute('aria-current', 'true');
  await expect(twoYears).toHaveAttribute('aria-busy', 'true');
  await expect(region).toHaveAttribute('aria-busy', 'true');
  release();

  await expect(page).toHaveURL(/\/analytics\?period=rolling-24-months$/);
  await expect(region).not.toHaveAttribute('aria-busy', 'true');
  await expect(twoYears).not.toHaveAttribute('aria-busy', 'true');
  await expectPeriod(page, 'rolling-24-months');
});

test('the keys 1 to 5 pick the quick Periods, named in each segment', async ({ page }) => {
  await seedSalary(Date.now());
  await page.goto('/analytics');
  await expect(page.getByTestId('period-region')).toBeVisible();
  await expect(periodControl(page).getByRole('link', { name: /^24M, / })).toHaveAttribute(
    'aria-keyshortcuts',
    '3',
  );

  // The keys work once the page has hydrated, which nothing on it shows: press until it answers.
  await expect(async () => {
    await page.keyboard.press('3');
    await expect(page).toHaveURL(/\/analytics\?period=rolling-24-months$/, { timeout: 1_000 });
  }).toPass();
  await page.keyboard.press('5');
  await expect(page).toHaveURL(/\/analytics\?period=all-time$/);
  // With a modifier the key is the browser's.
  await page.keyboard.press('Shift+1');
  await expect(page).toHaveURL(/\/analytics\?period=all-time$/);
});

test('the Unclassified row says how many Transactions are left to classify and opens the Unclassified page', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  // An Unclassified purchase in 2021: All time reaches it.
  await seedOldPurchase(suffix);

  await page.goto('/analytics?period=all-time');
  const classify = region(page, 'Profit and loss').getByRole('link', {
    name: /^\d+ Transactions? to classify/,
  });
  await expect(classify).toBeVisible();
  await classify.click();
  await expect(page).toHaveURL(/\/unclassified$/);
});

test('Critique prompt opens its preview over the Period, and Copy puts it on the clipboard', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const suffix = Date.now();
  const { bank, description } = await seedSalary(suffix);
  await seedOldPurchase(suffix);

  await page.goto('/analytics?period=rolling-24-months');
  const open = page.getByRole('button', { name: 'Critique prompt' });
  await expect(open).toBeEnabled();
  await open.click();

  // Built as the dialog opens: the preamble, then the Key figures over the page's Period.
  const dialog = page.getByRole('dialog', { name: 'Critique prompt' });
  const preview = dialog.getByRole('textbox', { name: 'Critique prompt preview' });
  await expect(preview).toHaveValue(/^Please critique the finances of a Swiss household/);
  await expect(preview).not.toBeEditable();
  await expect(dialog).toHaveAccessibleDescription(
    /^Paste it into the AI assistant of your choice/,
  );
  // The status is there, empty, before Copy, so a screen reader hears what Copy puts in it.
  await expect(dialog.getByRole('status')).toHaveText('');
  const text = await preview.inputValue();
  const dates = periodDates({ from: STARTS['rolling-24-months'], to: TODAY });
  expect(text).toContain('## Key figures');
  expect(text).toContain(`Period: Last 24 months, ${dates} (today).`);
  expect(text).not.toContain(bank);
  expect(text).not.toContain(description);

  await dialog.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect(dialog.getByRole('status')).toHaveText('Copied. Paste it into your AI assistant.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
});

/** The Critique prompt's opener, dialog and preview on the Analytics page. */
function critiquePrompt(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Critique prompt' });
  return {
    open: page.getByRole('button', { name: 'Critique prompt' }),
    dialog,
    preview: dialog.getByRole('textbox', { name: 'Critique prompt preview' }),
  };
}

/** Whether the whole text of a textarea is selected and focused, ready for Ctrl/⌘+C. */
const isWhollySelected = (textarea: Locator) =>
  textarea.evaluate(
    (element: HTMLTextAreaElement) =>
      document.activeElement === element &&
      element.value.length > 0 &&
      element.selectionStart === 0 &&
      element.selectionEnd === element.value.length,
  );

/** A clipboard the page can't write to: missing outside a secure context, or refusing. */
const UNWRITABLE_CLIPBOARDS = [
  {
    name: 'is missing (plain HTTP)',
    stub: () => Object.defineProperty(navigator, 'clipboard', { value: undefined }),
  },
  {
    name: 'refuses',
    stub: () =>
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) },
      }),
  },
];

for (const clipboard of UNWRITABLE_CLIPBOARDS) {
  test(`when the clipboard ${clipboard.name}, Copy selects the preview and says to press Ctrl/⌘+C`, async ({
    page,
  }) => {
    await page.addInitScript(clipboard.stub);
    await seedSalary(Date.now());

    await page.goto('/analytics?period=rolling-24-months');
    const { open, dialog, preview } = critiquePrompt(page);
    await open.click();
    await expect(preview).toHaveValue(/^Please critique the finances of a Swiss household/);
    await dialog.getByRole('button', { name: 'Copy', exact: true }).click();

    await expect(dialog.getByRole('status')).toHaveText('Press Ctrl/⌘+C to copy.');
    expect(await isWhollySelected(preview)).toBe(true);
  });
}

test('a Critique prompt that fails to build says so, and Retry builds it again', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto('/analytics?period=rolling-24-months');
  const { open, dialog, preview } = critiquePrompt(page);
  // The first build's request is lost on the way: the server action never answers.
  let isFirst = true;
  await page.route('**/analytics**', (route) => {
    const request = route.request();
    const isAction = request.method() === 'POST' && request.headers()['next-action'] !== undefined;
    if (!isAction || !isFirst) return route.fallback();
    isFirst = false;
    return route.abort();
  });

  await open.click();
  await expect(dialog.getByRole('alert')).toContainText("couldn't be built");
  await expect(preview).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Retry' }).click();

  await expect(preview).toHaveValue(/^Please critique the finances of a Swiss household/);
  await expect(dialog.getByRole('alert')).toHaveCount(0);
});

test('the Critique prompt works from the keyboard: Enter opens it, and Esc returns to the button', async ({
  page,
}) => {
  await seedSalary(Date.now());
  await page.goto('/analytics?period=rolling-24-months');
  const { open, dialog, preview } = critiquePrompt(page);

  await open.focus();
  await page.keyboard.press('Enter');
  await expect(preview).toHaveValue(/^Please critique/);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

test('with no Transactions yet, Critique prompt is disabled: Nothing to critique yet', async ({
  page,
}) => {
  await setAsideTransactions();
  try {
    await page.goto('/analytics');

    const { open } = critiquePrompt(page);
    await expect(open).toBeDisabled();
    await expect(open).toHaveAccessibleDescription('Nothing to critique yet');
    await expect(page.getByText('Nothing to critique yet')).toBeVisible();
  } finally {
    await restoreTransactions();
  }
});

test.describe('the Critique prompt on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the button and its dialog fit one column, with no sideways scroll', async ({ page }) => {
    await seedSalary(Date.now());
    await page.goto('/analytics?period=rolling-24-months');
    const { open, dialog, preview } = critiquePrompt(page);
    const scrollsSideways = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
    await expect(open).toBeInViewport({ ratio: 1 });
    expect(await scrollsSideways()).toBe(false);

    await open.tap();
    await expect(preview).toHaveValue(/^Please critique/);
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    await expect(dialog.getByRole('button', { name: 'Copy', exact: true })).toBeInViewport({
      ratio: 1,
    });
    expect(await scrollsSideways()).toBe(false);
  });
});
