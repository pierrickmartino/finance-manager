import { expect, test, type Locator, type Page } from '@playwright/test';
import { listAccounts } from '../src/server/services/accounts';
import { createCategory, createCategoryGroup } from '../src/server/services/categories';
import { swissToday } from '../src/server/services/fx/dates';
import { editClassification } from '../src/server/services/transactions';
import { createManualTransaction } from '../src/server/services/transactions/manual';
import {
  columns,
  CURRENT_MONTH,
  heatmap,
  heatmapRow,
  expectPeriod,
  pickPeriod,
  region,
  seedOldPurchase,
  seedSalary,
  YEAR,
} from './support/analytics';
import { withServices } from './support/services';

/**
 * Categories per interval (GLOSSARY), once a Card of Analytics and now a page of its own: its
 * one Period control, its tree of Category groups with Total and Average beside the Intervals,
 * every figure opening its Drill-down and leading back here, and its head row and first column
 * held in view as the table scrolls.
 */

const NAME = 'Categories per interval';

/** The page's search parameters, as it reads them. */
const searchOf = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);

/**
 * The table's scrolling box once the page has hydrated: from then on it holds its last columns at
 * its edge, which moves how far it scrolls to show a figure, and remembers its place.
 */
async function readyScroller(page: Page): Promise<Locator> {
  const scroller = region(page, NAME).getByTestId('heatmap-scroll');
  // Longer than usual: the table holds every Category the run has seeded, and hydrates whole.
  await expect(scroller).toHaveAttribute('style', /--pinned-width/, { timeout: 15_000 });
  return scroller;
}

/**
 * Rent in a complete year and today, on seedSalary's Account: a Category with something to
 * average over Since four years ago's complete years. 1'200.00 in mid-2023, 800.00 today.
 */
async function seedRent(suffix: number): Promise<string> {
  const groupName = `Home ${suffix}`;
  await withServices(async (ctx) => {
    const account = (await listAccounts(ctx)).find(
      (item) => item.name === `Analytics account ${suffix}`,
    );
    const group = await createCategoryGroup(ctx, { name: groupName, type: 'expense' });
    const flat = await createCategory(ctx, { groupId: group.id, name: 'Flat' });
    for (const [bookingDate, amountMinor] of [
      [`${Number(YEAR) - 2}-06-15`, -1_200_00],
      [swissToday(), -800_00],
    ] as const) {
      const transaction = await createManualTransaction(ctx, {
        accountId: account!.id,
        bookingDate,
        amountMinor,
        description: `Rent ${suffix} ${bookingDate}`,
      });
      await editClassification(ctx, transaction.id, { categoryId: flat.id });
    }
  });
  return groupName;
}

test("opens from the Pages menu's Overview group over Last 12 months, each group over its Categories with Total and Average", async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);

  await page.goto('/analytics');
  const openPagesMenu = () => page.getByRole('button', { name: /, switch page$/ }).click();
  const nav = page.getByRole('navigation', { name: 'Main' });
  await openPagesMenu();
  await nav.getByRole('list', { name: 'Overview' }).getByRole('link', { name: NAME }).click();

  await expect(page).toHaveURL(/\/analytics\/categories$/);
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
  await expectPeriod(page, 'rolling-12-months');
  await expect(heatmapRow(page, NAME, `Pay ${suffix}`)).toBeVisible();
  await expect(heatmapRow(page, NAME, `Pay ${suffix} › Salary`)).toBeVisible();
  expect((await columns(page, NAME)).slice(-2)).toEqual(['Total', 'Average\nper month']);
  // Analytics no longer draws it, and its own link is the current page, not Analytics.
  await openPagesMenu();
  await expect(
    nav.getByRole('list', { name: 'Overview' }).getByRole('link', { name: NAME }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(nav.getByRole('link', { name: 'Analytics' })).not.toHaveAttribute('aria-current');
  await page.goto('/analytics');
  await expect(page.getByRole('region', { name: 'Profit per interval' })).toBeVisible();
  await expect(region(page, NAME)).toHaveCount(0);
});

test('a subtotal opens its Drill-down, which leads back to the page over its Period', async ({
  page,
}) => {
  const suffix = Date.now();
  const { description } = await seedSalary(suffix);

  await page.goto('/analytics/categories?period=rolling-90-days');
  await heatmapRow(page, NAME, `Pay ${suffix}`)
    .getByRole('link', { name: new RegExp(`^Pay ${suffix}, ${CURRENT_MONTH} to date: `) })
    .click();

  await expect(page).toHaveURL(/\/drill\?.*origin=categoriesPerInterval/);
  await expect(page).toHaveURL(/originPeriod=rolling-90-days/);
  await expect(
    page.getByRole('table', { name: 'Drill-down Transactions' }).getByText(description),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Categories per interval' }).click();
  await expect(page).toHaveURL(/\/analytics\/categories\?period=rolling-90-days$/);
  await expectPeriod(page, 'rolling-90-days');
});

test('picking a Period reads it by year, averaging each row over the complete years only', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  const home = await seedRent(suffix);

  await page.goto('/analytics/categories');
  await pickPeriod(page, 'this-year-and-last-4');
  await expect.poll(() => searchOf(page)).toEqual({ period: 'this-year-and-last-4' });

  // Five years, this one to date, then Total and Average.
  await expect.poll(async () => (await columns(page, NAME)).length).toBe(7);
  const flat = heatmapRow(page, NAME, `${home} › Flat`);
  // 1'200.00 over the four complete years: 300.00 a year; today's 800.00 is left out.
  const average = flat.getByRole('link', { name: /average per complete year: / });
  await expect(average).toHaveAccessibleName(/300\.00/);
  // Each complete year is shaded against that average and says so; the running one is not compared.
  // Its thousands follow once any figure in the table, whichever test seeded it, reaches 100'000.
  await expect(
    flat.getByRole('link', { name: new RegExp(`, ${Number(YEAR) - 2}: `) }),
  ).toHaveAccessibleName(/1'200\.00, far above usual( \(1\.2k\))?$/);
  await expect(
    flat.getByRole('link', { name: new RegExp(`, ${YEAR} to date: `) }),
  ).toHaveAccessibleName(/800\.00( \(0\.8k\))?$/);
  // The salary falls only in the running year: nothing to average.
  await expect(
    heatmapRow(page, NAME, `Pay ${suffix} › Salary`).getByTitle(
      'Nothing booked in a complete year',
    ),
  ).toBeVisible();

  await average.click();
  await expect(page).toHaveURL(/\/drill\?.*measure=average/);
  await expect(page.getByRole('table', { name: 'Drill-down Transactions' })).toContainText(
    `Rent ${suffix} ${Number(YEAR) - 2}-06-15`,
  );
  await expect(page.getByRole('table', { name: 'Drill-down Transactions' })).not.toContainText(
    `Rent ${suffix} ${swissToday()}`,
  );
});

test('on a phone, the head row and the Category names stay in view as the table scrolls, and the page never scrolls sideways', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  await page.setViewportSize({ width: 390, height: 700 });

  await page.goto('/analytics/categories');
  const table = heatmap(page, NAME);
  await expect(table).toBeVisible();
  const scroller = region(page, NAME).getByTestId('heatmap-scroll');
  const name = heatmapRow(page, NAME, `Pay ${suffix} › Salary`).getByRole('rowheader');
  const head = table.getByRole('columnheader', { name: 'Total' });

  const pageOverflows = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(pageOverflows).toBe(false);
  expect(await scroller.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
    true,
  );

  // Sideways: the name keeps its place while the Intervals move under it.
  const nameX = (await name.boundingBox())!.x;
  await scroller.evaluate((element) => element.scrollTo({ left: element.scrollWidth }));
  await expect.poll(async () => (await name.boundingBox())!.x).toBe(nameX);

  // Down: the head row stays at the top of the table.
  const top = (await scroller.boundingBox())!.y;
  await scroller.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
  await expect
    .poll(async () => Math.round((await head.boundingBox())!.y - top))
    .toBeLessThanOrEqual(1);
});

test('on a wide enough tile, Total and Average stay at the right edge as the Intervals scroll under them', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  await seedOldPurchase(suffix);
  await page.setViewportSize({ width: 1024, height: 768 });

  await page.goto('/analytics/categories');
  const table = heatmap(page, NAME);
  await expect(table).toBeVisible();
  const scroller = await readyScroller(page);
  const total = table.getByRole('columnheader', { name: 'Total' });
  const average = table.getByRole('columnheader', { name: /^Average/ });
  const box = (await scroller.boundingBox())!;

  // Both answers show at once, before scrolling, beside the start of the Intervals.
  for (const head of [total, average]) {
    const { x, width } = (await head.boundingBox())!;
    expect(x + width).toBeLessThanOrEqual(box.x + box.width);
  }
  const totalX = (await total.boundingBox())!.x;
  await scroller.evaluate((element) => element.scrollTo({ left: element.scrollWidth / 2 }));
  await expect.poll(async () => (await total.boundingBox())!.x).toBeCloseTo(totalX, 0);
});

test('an Interval chosen stays in the URL, across a Period change and a Drill-down’s way back', async ({
  page,
}) => {
  const suffix = Date.now();
  await seedSalary(suffix);
  const home = await seedRent(suffix);
  const interval = page.getByRole('navigation', { name: 'Interval' });

  // Five years, read by year: the grain the Period's length gives, chosen in the toggle.
  await page.goto('/analytics/categories?period=this-year-and-last-4');
  await expect(interval.getByRole('link', { name: 'Year' })).toHaveAttribute(
    'aria-current',
    'true',
  );

  await interval.getByRole('link', { name: 'Quarter' }).click();
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'this-year-and-last-4', interval: 'quarter' });
  await expect(interval.getByRole('link', { name: 'Quarter' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(
    heatmap(page, NAME).getByRole('columnheader', { name: /^Average per complete quarter$/ }),
  ).toBeVisible();

  // A Period change keeps it.
  await pickPeriod(page, 'this-year-and-last-1');
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'this-year-and-last-1', interval: 'quarter' });

  // So does a Drill-down's way back.
  await heatmapRow(page, NAME, `${home} › Flat`)
    .getByRole('link', { name: /, Total: / })
    .click();
  await expect(page).toHaveURL(/\/drill\?.*originInterval=quarter/);
  await page.getByRole('link', { name: 'Back to Categories per interval' }).click();
  await expect
    .poll(() => searchOf(page))
    .toEqual({ period: 'this-year-and-last-1', interval: 'quarter' });
});

test('back from a Drill-down, the table is scrolled where it was and the figure opened has focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const suffix = Date.now();
  await seedSalary(suffix);
  // So that the quarter read below is whole: the Period starts at the first Transaction.
  await seedOldPurchase(suffix);
  const home = await seedRent(suffix);

  // Five years by quarter: wider than the tile, whose rows are every Category the run has seeded.
  await page.goto('/analytics/categories?period=this-year-and-last-4&interval=quarter');
  const scroller = await readyScroller(page);
  const figure = heatmapRow(page, NAME, `${home} › Flat`).getByRole('link', {
    name: new RegExp(`, Q2 ${Number(YEAR) - 2}: `),
  });
  await figure.scrollIntoViewIfNeeded();
  const before = await scroller.evaluate((box) => [box.scrollLeft, box.scrollTop]);
  expect(before[0]).toBeGreaterThan(0);

  await figure.click();
  await expect(page).toHaveURL(/\/drill\?/);
  await page.getByRole('link', { name: 'Back to Categories per interval' }).click();
  await readyScroller(page);

  await expect(figure).toBeFocused();
  expect(await scroller.evaluate((box) => [box.scrollLeft, box.scrollTop])).toEqual(before);
});
