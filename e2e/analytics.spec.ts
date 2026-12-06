import { expect, test, type Locator, type Page } from '@playwright/test';
import { periodDates } from '../src/lib/analytics/period';
import { formatPeriod } from '../src/lib/format';
import { createAccount, listAccounts } from '../src/server/services/accounts';
import { createBank } from '../src/server/services/banks';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { addDays, swissToday } from '../src/server/services/fx/dates';
import { editClassification } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import { leadFontSize } from './support/card-layout';
import { expectDirections, seedDirections } from './support/recent-transactions';
import { withServices } from './support/services';
import {
  columns,
  CURRENT_MONTH,
  expectPeriod,
  heatmap,
  LAST_YEAR,
  MONTH,
  monthsAgo,
  periodControl,
  pickPeriod,
  QUARTER,
  QUARTERS,
  region,
  ROLLING_MONTHS,
  ROLLING_START,
  STARTS,
  seedGrocery,
  seedOldPurchase,
  seedPurchase,
  seedSalary,
  TODAY,
  YEAR,
} from './support/analytics';

/**
 * Analytics (spec #170, #204): the Period control, and each section drawn as its own
 * card: Spending Insights, Recent transactions, Income vs. expense, Account balances in CHF, Spending by Category, Income and expense per
 * interval, Net cash flow, and the Profit per interval heatmap.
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
    page.getByTestId('period-control').getByText(periodDates({ from: ROLLING_START, to: TODAY })),
  ).toBeVisible();
});

test("the six Cards stand in two groups, each under its heading, the Cards' titles a level below", async ({
  page,
}) => {
  await seedPurchase(Date.now());
  const groups = {
    'Balances and categories': ['Account balances in CHF', 'Spending by Category'],
    'Per interval': [
      'Income vs. expense',
      'Income and expense per interval',
      'Net cash flow',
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
  // A Card that follows the page shows its Period as an icon, its name kept for the dropdown.
  const spending = region(page, 'Spending by Category');
  await expect(spending.getByTestId('card-period-mark')).toHaveCount(0);
  await expect(spending.getByLabel('Period for Spending by Category')).toHaveValue('');
  await expect(spending.getByText('Same as page', { exact: true })).toHaveCount(0);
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

  // Last 12 months: a month each, the first cut short (unless it starts on the 1st) and the
  // current one starred as running, then Total.
  await page.goto('/analytics');
  await expect(heatmap(page, name)).toBeVisible();
  let headers = await columns(page, name);
  expect(headers).toHaveLength(ROLLING_MONTHS + 1);
  expect(headers.slice(-2)).toEqual([`${CURRENT_MONTH.split(' ')[0]}*`, 'Total']);
  expect(headers[0]!.endsWith('*')).toBe(ROLLING_MONTHS === 13);
  for (const row of ['Income', 'Expense', 'Capital', 'Profit', 'Net cash flow']) {
    await expect(
      heatmap(page, name).getByRole('rowheader', { name: row, exact: true }),
    ).toBeVisible();
  }
  // Profit and loss: the whole Period's statement (a row's name may carry its note on what other
  // tests' data leaves out).
  for (const row of ['Income', 'Expense', 'Profit', 'Capital', 'Net cash flow']) {
    await expect(
      region(page, 'Profit and loss').getByRole('rowheader', { name: new RegExp(`^${row}`) }),
    ).toBeVisible();
  }

  // Since last year: by quarter, from 1 January last year.
  await pickPeriod(page, 'this-year-and-last-1');
  await expect(page).toHaveURL(/\/analytics\?period=this-year-and-last-1$/);
  await expect(
    heatmap(page, name)
      .getByRole('columnheader')
      .nth(QUARTERS - 1),
  ).toHaveText(`${formatPeriod(QUARTER)}*`);
  headers = await columns(page, name);
  expect(headers).toHaveLength(QUARTERS + 1);
  await expect(figureCaption(`Since ${LAST_YEAR}`)).toBeVisible();

  // Since four years ago: by year, the first four years before this one.
  await pickPeriod(page, 'this-year-and-last-4');
  await expect(page).toHaveURL(/\/analytics\?period=this-year-and-last-4$/);
  await expect(heatmap(page, name).getByRole('columnheader').nth(4)).toHaveText(`${YEAR}*`);
  headers = await columns(page, name);
  expect(headers).toHaveLength(5 + 1);
  expect(headers[0]).toBe(String(Number(YEAR) - 4));
  await expect(figureCaption(`Since ${Number(YEAR) - 4}`)).toBeVisible();
  await expect(
    region(page, 'Net cash flow').getByRole('link', {
      name: new RegExp(`^${YEAR} to date: `),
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

test('Spending Insights judges the last complete month whatever the Period and opens its Transactions', async ({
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

  // Last 30 days holds no complete month, yet the insight still speaks of the last one.
  await page.goto('/analytics?period=rolling-30-days');
  const latest = page.getByRole('link', { name: 'See the Transactions' });
  await expect(page.getByRole('heading', { name: /^Spending is / })).toBeVisible();
  await latest.click();
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  await expect(
    page.getByRole('table', { name: 'Drill-down Transactions' }).getByText(description, {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=rolling-30-days$/);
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

  const control = page.getByTestId('period-control');
  const top = (await control.boundingBox())!.y;
  await page.evaluate((by) => window.scrollTo(0, by), top + 20);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(top);
  await expect.poll(async () => (await control.boundingBox())?.y).toBe(0);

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
  await expect(tiles[0]!.getByText('Today', { exact: true })).toBeVisible();
  await expect(tiles[1]!.getByText('Last 12 months', { exact: true })).toBeVisible();
  // Each figure reads when it stands top right, beside its label.
  const captionBeside = async (tile: (typeof tiles)[number], caption: string) => {
    const label = (await tile.getByRole('heading').boundingBox())!;
    const box = (await tile.getByText(caption, { exact: true }).boundingBox())!;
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
  await expect(tiles[0]!.getByText('Today', { exact: true })).toBeVisible();
  await expect(tiles[1]!.getByText(`Since ${Number(YEAR) - 4}`, { exact: true })).toBeVisible();
  await amountOf(0).click();
  await expect(page).toHaveURL(new RegExp(`/accounts\\?date=${swissToday()}$`));
});

test("a Key figure's change line opens both stretches of days, and Net worth's the Accounts then", async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);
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
  // The 365 days before the Period, which end last year.
  await expect(changeOf('Net cash flow')).toHaveAccessibleName(
    new RegExp(
      `^(Up|Down|Unchanged) .*vs \\d+ \\w+( \\d{4})? – \\d+ \\w+ ${beforePeriod.slice(0, 4)}`,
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
  await expect(page).toHaveURL(new RegExp(`/accounts\\?date=${lastMonthEnd}$`));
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
      // Inside its figure, dot and line included, and the figure not overflowing either.
      const box = (await tile.boundingBox())!;
      for (const part of [sparkline.locator('svg'), sparkline.locator('span')]) {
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

  for (const period of ['rolling-30-days', 'this-year-and-last-1', 'this-year-and-last-4']) {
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

test('Recent transactions says which way each row moved money, a Transfer on both its sides, and View all opens the Transactions', async ({
  page,
}) => {
  const rows = await seedDirections(Date.now());

  await page.goto('/analytics');
  await expectDirections(page, rows);

  await region(page, 'Recent transactions').getByRole('link', { name: 'View all' }).click();
  await expect(page).toHaveURL(/\/transactions$/);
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
  // The total in the hole, opening all spending in the Period.
  await expect(ring.getByRole('link', { name: /^Total/ })).toHaveAttribute(
    'href',
    /^\/drill\?.*origin=analytics/,
  );
  // No more ranking facts over the Period's intervals.
  await expect(section.getByText(/^(Heaviest|Lightest) quarter: |^Quarterly average$/)).toHaveCount(
    0,
  );

  // Every part listed with its share, this test's Furniture among them.
  const rows = section.getByTestId('ring-list').getByRole('listitem');
  expect(await rows.count()).toBeGreaterThan(0);
  for (const row of await rows.all()) await expect(row).toHaveText(/(<1|\d+)%$/);
  const furniture = section.getByRole('link', { name: new RegExp(`^${group} › Furniture`) });
  await expect(furniture).toHaveText(/(<1|\d+)%$/);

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

test('Net cash flow has a bar per interval, the current one to date, each opening its Drill-down', async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const flow = region(page, 'Net cash flow');
  const running = (label: string) =>
    flow.getByRole('link', { name: new RegExp(`^${label} to date: `) });

  await page.goto('/analytics?period=this-year-and-last-1');
  await expect(running(formatPeriod(QUARTER))).toBeVisible();
  // Its best and weakest quarters, or heaviest and lightest when every quarter loses money.
  await expect(flow.getByText(/^(Weakest|Lightest) quarter: /)).toBeVisible();

  await page.goto('/analytics?period=this-year-and-last-4');
  await expect(running(YEAR)).toBeVisible();
  // At most one bar per interval: the Period's 5 years.
  expect(await flow.getByRole('link', { name: /^\d{4}( to date)?: / }).count()).toBe(5);

  // On a wide screen it opens the last row, left of Profit per interval.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/analytics');
  // Both stream in after the page: measure them once drawn.
  await expect(running(CURRENT_MONTH)).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  const flowBox = (await flow.boundingBox())!;
  const profitBox = (await region(page, 'Profit per interval').boundingBox())!;
  expect(flowBox.y).toBe(profitBox.y);
  expect(flowBox.x + flowBox.width).toBeLessThan(profitBox.x);

  await running(CURRENT_MONTH).click();
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  await expect(
    page.getByRole('table', { name: 'Drill-down Transactions' }).getByText(description),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=rolling-12-months$/);
});

test("Net cash flow's bars show a plate naming the Interval in full, by the page's Period or the Card's own", async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const flow = region(page, 'Net cash flow');
  const plate = flow.getByTestId('trend-bar-plate');
  const quarter = `Q${QUARTER.slice(-1)} ${YEAR}`;
  const amountOf = async (bar: Locator) =>
    (await bar.getAttribute('aria-label'))!.split(': ').at(-1)!;

  // By month over Last 90 days: the first month cut short at the Period's start is "(partial)".
  await page.goto('/analytics?period=rolling-90-days');
  const first = flow.getByRole('figure').getByRole('link').first();
  await expect(first).toBeVisible();
  await first.hover();
  const start = STARTS['rolling-90-days'];
  const firstMonth = new Date(`${start}T12:00:00Z`).toLocaleString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  await expect(plate.locator('p').first()).toHaveText(
    start.endsWith('-01') ? firstMonth : `${firstMonth} (partial)`,
  );
  await expect(plate.locator('p').last()).toHaveText(await amountOf(first));

  // Pinned to Since last year, the Card reads quarters: the running one "to date".
  await page.goto('/analytics?period=rolling-90-days&net-cash-flow=this-year-and-last-1');
  const running = flow.getByRole('link', {
    name: new RegExp(`^${formatPeriod(QUARTER)} to date: `),
  });
  await running.hover();
  await expect(plate.locator('p').first()).toHaveText(`${quarter} to date`);
  await expect(plate.locator('p').last()).toHaveText(await amountOf(running));
});

/**
 * An expense on seedSalary's Account on the first day of Last 12 months, so the Period's first
 * month, cut short when it starts after the 1st, has a bar to hatch.
 */
async function seedFirstDayExpense(suffix: number): Promise<void> {
  await withServices(async (ctx) => {
    const account = (await listAccounts(ctx)).find(
      (item) => item.name === `Analytics account ${suffix}`,
    );
    const group = await createCategoryGroup(ctx, { name: `Early ${suffix}`, type: 'expense' });
    const rent = await createCategory(ctx, { groupId: group.id, name: 'Rent' });
    const transaction = await createManualTransaction(ctx, {
      accountId: account!.id,
      bookingDate: ROLLING_START,
      amountMinor: -500_00,
      description: `Analytics first day ${suffix}`,
    });
    await editClassification(ctx, transaction.id, { categoryId: rent.id });
  });
}

test('Income and expense per interval sits beside Spending by Category, a bar pair per interval, the partial ones hatched, each bar opening its Drill-down', async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);
  await seedGrocery(suffix);
  await seedOldPurchase(suffix);
  await seedFirstDayExpense(suffix);
  const card = region(page, 'Income and expense per interval');
  // The running month "to date", one cut short at the Period's start "(partial)".
  const bar = (label: string, side: 'Income' | 'Expense', suffix: string) =>
    card.getByRole('link', { name: new RegExp(`^${label} ${suffix}, ${side}: `) });
  const running = bar(CURRENT_MONTH, 'Income', 'to date');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/analytics');
  await expect(running).toBeVisible();
  // No sentence over its lead figure.
  await expect(card.getByText(/^Income beat expense in /)).toHaveCount(0);
  // A pair for every month of the Period, Income and Expense named in its legend.
  await expect(card.getByRole('link', { name: /, Income: / })).toHaveCount(ROLLING_MONTHS);
  await expect(card.getByRole('link', { name: /, Expense: / })).toHaveCount(ROLLING_MONTHS);
  await expect(card.getByRole('figure').getByText('Income', { exact: true })).toBeVisible();
  // The running month is hatched, and so is the first when the Period cuts it short.
  await expect(running.locator('.bg-hatch')).toBeAttached();
  if (ROLLING_MONTHS === 13) {
    await expect(
      bar(formatPeriod(ROLLING_START.slice(0, 7)), 'Expense', '\\(partial\\)').locator('.bg-hatch'),
    ).toBeAttached();
  }
  await expect(card.getByRole('link', { name: / to date, Income: / })).toHaveCount(1);
  await expect(card.getByRole('link', { name: /\(partial\), Income: / })).toHaveCount(
    ROLLING_MONTHS === 13 ? 1 : 0,
  );

  // Just after Spending by Category, on its right in the same row.
  const spending = region(page, 'Spending by Category');
  await expect(spending.getByTestId('ring')).toBeVisible();
  // Neither Card has a lead under its title.
  await expect(spending.getByTestId('card-lead')).toHaveCount(0);
  await expect(card.getByTestId('card-lead')).toHaveCount(0);
  // The average profit is a line across the bars, named in the legend, with no facts under it.
  await expect(card.getByTestId('average-profit-line')).toBeAttached();
  await expect(card.getByText('Average profit')).toBeVisible();
  await expect(card.getByText(/^Kept per /)).toHaveCount(0);
  const cardBox = (await card.boundingBox())!;
  const spendingBox = (await spending.boundingBox())!;
  expect(cardBox.y).toBe(spendingBox.y);
  expect(spendingBox.x + spendingBox.width).toBeLessThan(cardBox.x);

  await running.click();
  await expect(page).toHaveURL(/\/drill\?.*origin=analytics/);
  await expect(
    page.getByRole('table', { name: 'Drill-down Transactions' }).getByText(description),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Analytics' }).click();
  await expect(page).toHaveURL(/\/analytics\?period=rolling-12-months$/);

  // At phone width every pair stays, with no horizontal page scroll.
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/analytics');
  await expect(running).toBeVisible();
  await expect(card.getByRole('link', { name: /, Income: / })).toHaveCount(ROLLING_MONTHS);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false);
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
    new RegExp(`^Income and expense, ${days} points from .+ to date\\.`),
  );
  // No sentence over its lead figure, only the legend.
  await expect(card.getByText('Profit', { exact: true })).toHaveCount(0);
  // Each area and each line curves smoothly through its points: no straight segments.
  const marks = card.locator('svg path');
  expect(await marks.count()).toBeGreaterThanOrEqual(4);
  for (const d of await marks.evaluateAll((paths) => paths.map((p) => p.getAttribute('d')!))) {
    expect(d).toMatch(/^M[^L]* C/);
    // Through about a point a month over the year, not one a day.
    expect(d.match(/C/g)!.length).toBeLessThanOrEqual(16);
  }
  // No facts under the chart; its legend sits at the top right, under the Card's Period.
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

  // The first Card, under Profit and loss and flush with its left edge.
  const statement = region(page, 'Profit and loss');
  await expect(statement).not.toHaveAttribute('aria-busy', 'true');
  const cardBox = (await card.boundingBox())!;
  const statementBox = (await statement.boundingBox())!;
  expect(cardBox.x).toBe(statementBox.x);
  expect(statementBox.y + statementBox.height).toBeLessThan(cardBox.y);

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
 * An Analytics section by its name; Spending Insights, once it has an insight, is named by its
 * headline instead.
 */
function section(page: Page, name: string): Locator {
  return name === 'Spending Insights'
    ? region(page, name).or(page.locator('section[aria-labelledby="overview-insight"]'))
    : region(page, name);
}

/** The spine: Profit and loss, then the quiet insight under it. */
const ANALYTICS_SPINE = ['Profit and loss', 'Spending Insights'];
/** The aside beside the spine. */
const ANALYTICS_ASIDE = ['Recent transactions'];
/** The Cards under Profit and loss, in pairs, each left to right. */
const ANALYTICS_CARD_ROWS = [
  ['Income vs. expense', 'Account balances in CHF'],
  ['Spending by Category', 'Income and expense per interval'],
  ['Net cash flow', 'Profit per interval'],
];

test('on a wide screen Profit and loss is the spine, two thirds wide with the insight under it, its aside in the last third and the Cards in pairs under it; one column on a phone', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedGrocery(suffix);
  const names = [...ANALYTICS_SPINE, ...ANALYTICS_ASIDE, ...ANALYTICS_CARD_ROWS.flat()];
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
  const card = wide.get(ANALYTICS_CARD_ROWS[0]![0]!)!;
  // The statement: on the page itself, no tile, about two thirds of the width.
  expect(
    await section(page, 'Profit and loss').evaluate(
      (node) => getComputedStyle(node).backgroundColor,
    ),
  ).toBe('rgba(0, 0, 0, 0)');
  expect(statement.width).toBeGreaterThan(main.width * 0.6);
  expect(statement.width).toBeLessThan(main.width * 0.7);

  // The insight: under the statement, as wide as it, a tile on the spine.
  const insight = wide.get('Spending Insights')!;
  expect(insight.x).toBe(statement.x);
  expect(Math.round(insight.width)).toBe(Math.round(statement.width));
  expect(insight.y).toBeGreaterThan(statement.y + statement.height);

  // The aside: from the statement's top, in the last third, right of the statement.
  const recent = wide.get('Recent transactions')!;
  expect(recent.y).toBe(statement.y);
  expect(recent.x).toBeGreaterThan(statement.x + statement.width);
  expect(Math.round(recent.width)).toBe(Math.round(card.width));

  // The Cards: pairs under the spine, each a third of the page wide, as its aside is.
  let rowBottom = insight.y + insight.height;
  for (const row of ANALYTICS_CARD_ROWS) {
    const [left, right] = row.map((name) => wide.get(name)!);
    expect(left!.x, row[0]).toBe(statement.x);
    expect(right!.y, row[1]).toBe(left!.y);
    expect(Math.round(right!.height), row[1]).toBe(Math.round(left!.height));
    expect(Math.round(right!.width), row[1]).toBe(Math.round(left!.width));
    expect(left!.x + left!.width, row[1]).toBeLessThan(right!.x);
    expect(right!.x + right!.width, row[1]).toBeLessThanOrEqual(statement.x + statement.width + 1);
    expect(left!.y, row[0]).toBeGreaterThan(rowBottom);
    rowBottom = left!.y + left!.height;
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
    'Income and expense per interval',
    'Net cash flow',
    'Account balances in CHF',
    'Spending by Category',
    'Profit per interval',
  ]) {
    await expect(
      region(page, name).getByText(/left out: no FX rate yet to convert (it|them) to CHF\./),
    ).toBeVisible();
  }
  // Profit and loss flags the rows it weighs on: Expense, Profit and Net cash flow.
  const statement = region(page, 'Profit and loss');
  for (const row of ['Expense', 'Profit', 'Net cash flow']) {
    await expect(
      statement
        .getByRole('rowheader', { name: new RegExp(`^${row}`) })
        .getByText(/left out: no FX rate yet to convert (it|them) to CHF\./),
    ).toBeVisible();
  }
  // Spending Insights too, whether it draws its insight or says why it can't yet.
  // And the two Key figures and three Profit and loss rows it weighs on.
  await expect(notes).toHaveCount(7 + 2 + 3);
});

test('on a wide screen the third-width sections draw their lead a size down, from their own width', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedGrocery(suffix);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/analytics');
  // Measured once every section has streamed in: a placeholder draws a lead of its own.
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  // About 355px inside at 1280, under the Card's lead threshold (28rem): the smaller size.
  await expect(region(page, 'Net cash flow').getByTestId('card-lead')).toBeVisible();
  expect(await leadFontSize(region(page, 'Net cash flow'))).toBe('20px');
  // Account balances has no lead: its Banks' amounts and total row say it all.
  await expect(region(page, 'Account balances in CHF').getByTestId('card-lead')).toHaveCount(0);
});
