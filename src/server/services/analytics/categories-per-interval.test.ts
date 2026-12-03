import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fixToday,
  labels,
  openDrill,
  originOf,
  seedAccount,
  seedClassified,
  seedEarlyStart,
} from '@test/support/analytics';
import { MONTHLY, QUARTERLY, YEARLY } from '@test/support/periods';
import { presetPeriod, type PresetPeriod } from '@/lib/analytics/period';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createCategory, createCategoryGroup, type Category } from '../categories';
import { splitTransaction } from '../transactions';
import { linkTransfer, transactionSide } from '../transfers';
import { loadCategoriesPerInterval, type CategoriesPerIntervalTable } from '.';

/**
 * Categories per interval (spec #170, ticket #172), once a Card of Analytics and now a page of its
 * own (GLOSSARY): read over that page's Period, each Drill-down leading back there.
 */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

/**
 * Today is 20 March 2025. Groups are created Capital first so the table's Income, Expense,
 * Capital order cannot come from creation order. Salary in January and March (to date); a
 * Bonus with nothing booked; groceries with a refund and an EUR purchase in January; a split
 * purchase in February, part groceries and part property; a restaurant meal in March; groceries
 * in February 2024, before Last 12 months; a Transfer out to the EUR Account; and a Travel
 * group whose only Category has nothing booked.
 */
async function dataset(): Promise<void> {
  const capital = await createCategoryGroup(t.ctx, { name: 'Capital', type: 'capital' });
  const travel = await createCategoryGroup(t.ctx, { name: 'Travel', type: 'expense' });
  const food = await createCategoryGroup(t.ctx, { name: 'Food', type: 'expense' });
  const income = await createCategoryGroup(t.ctx, { name: 'Income', type: 'income' });
  const salary = await createCategory(t.ctx, { groupId: income.id, name: 'Salary' });
  await createCategory(t.ctx, { groupId: income.id, name: 'Bonus' });
  const groceries = await createCategory(t.ctx, { groupId: food.id, name: 'Groceries' });
  const restaurants = await createCategory(t.ctx, { groupId: food.id, name: 'Restaurants' });
  await createCategory(t.ctx, { groupId: travel.id, name: 'Hotels' });
  const property = await createCategory(t.ctx, { groupId: capital.id, name: 'Property' });
  const as = (category: Category) => ({ categoryId: category.id });

  const ubs = await seedAccount(t.ctx, 'UBS');
  await seedEarlyStart(t.ctx, ubs);
  const ca = await seedAccount(t.ctx, 'CA', 'EUR');
  await seedEurRates(t.ctx, [['2025-01-10', '0.9400']]);

  const [, , , , split, , , transferOut] = await seedClassified(t.ctx, ubs, [
    { bookingDate: '2025-01-25', amountMinor: 600_000, classify: as(salary) },
    { bookingDate: '2025-03-10', amountMinor: 300_000, classify: as(salary) },
    { bookingDate: '2025-01-10', amountMinor: -12_000, classify: as(groceries) },
    { bookingDate: '2025-01-20', amountMinor: 2_000, classify: as(groceries) },
    { bookingDate: '2025-02-03', amountMinor: -30_000 },
    { bookingDate: '2025-03-05', amountMinor: -4_500, classify: as(restaurants) },
    { bookingDate: '2024-02-10', amountMinor: -999, classify: as(groceries) },
    { bookingDate: '2025-02-20', amountMinor: -100_000, classify: as(groceries) },
  ]);
  await splitTransaction(t.ctx, split!, [
    { amountMinor: -20_000, categoryId: groceries.id },
    { amountMinor: -10_000, categoryId: property.id },
  ]);
  const [, transferIn] = await seedClassified(t.ctx, ca, [
    // EUR -100.00 at 0.94: CHF -94.00.
    { bookingDate: '2025-01-11', amountMinor: -10_000, classify: as(groceries) },
    { bookingDate: '2025-02-20', amountMinor: 100_000 },
  ]);
  await linkTransfer(t.ctx, {
    sides: [transactionSide(transferOut!), transactionSide(transferIn!)],
  });
}

/** The page's table over a Period, once its figures arrive. */
async function load(period: PresetPeriod) {
  return await (
    await loadCategoriesPerInterval(t.ctx, period)
  ).table;
}

/**
 * A table's tree heatmap, flat: its columns and their keys, then every row in the tree's order
 * (each group's subtotal before its Categories) with its values and Total, its Average link, and
 * every figure it draws with the Drill-down that should give it.
 */
function flat(table: CategoriesPerIntervalTable) {
  const { columns, sections } = table.heatmap;
  const rows = sections.flatMap((section) =>
    section.groups.flatMap((group) => [group.subtotal, ...group.children]),
  );
  return {
    columns,
    keys: columns.map((column) => column.key),
    rows,
    cells: rows.map((row) => row.cells.map((cell) => cell?.value ?? null)),
    rowTotals: rows.map((row) => row.total),
    averageHrefs: rows.map((row) => row.averageHref),
    linked: rows.flatMap((row) => [
      ...row.cells.flatMap((cell) => (cell ? [{ value: cell.value, href: cell.href }] : [])),
      { value: row.total, href: row.totalHref },
    ]),
  };
}

describe('Categories per interval', () => {
  it('is a heatmap of each group subtotal then its Categories with an amount, Income then Expense then Capital', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await load(MONTHLY);
    const data = flat(card);

    expect(card.name).toBe('Categories per interval');
    expect(card.isEmpty).toBe(false);
    expect(data.columns).toHaveLength(13);
    // Cut short at the Period's start, and to date.
    expect(data.columns[0]).toMatchObject({ key: '2024-03', isPartial: true });
    expect(data.columns.at(-1)).toMatchObject({ key: '2025-03', isPartial: true });
    // Bonus and Hotels have nothing booked, so they are hidden, and so is the Travel group.
    expect(labels(data.rows)).toEqual([
      'Income',
      'Income › Salary',
      'Food',
      'Food › Groceries',
      'Food › Restaurants',
      'Capital',
      'Capital › Property',
    ]);
    const empty = Array<null>(10).fill(null);
    // Groceries in January: -120.00 + 20.00 refund + EUR -100.00 at 0.94 = -194.00. The split
    // purchase counts -200.00 under Groceries and -100.00 under Property; the Transfer counts
    // nowhere.
    expect(data.rows.slice(2, 5).map((_, r) => [data.cells[r + 2], data.rowTotals[r + 2]])).toEqual(
      [
        [[...empty, -19_400, -20_000, -4_500], -43_900],
        [[...empty, -19_400, -20_000, null], -39_400],
        [[...empty, null, null, -4_500], -4_500],
      ],
    );
    expect(data.rowTotals[0]).toBe(900_000);
    expect(data.rowTotals[5]).toBe(-10_000);
  });

  it('outlines its rows as a tree: a section per type, each group subtotal over its Categories', async () => {
    fixToday('2025-03-20');
    await dataset();

    const { sections } = (await load(MONTHLY)).heatmap;

    // A Category keeps its whole label as its row's and shows its own name.
    expect(
      sections.map((section) => ({
        label: section.label,
        groups: section.groups.map((group) => ({
          subtotal: group.subtotal.label,
          children: group.children.map((child) => [child.label, child.name]),
        })),
      })),
    ).toEqual([
      {
        label: 'Income',
        groups: [{ subtotal: 'Income', children: [['Income › Salary', 'Salary']] }],
      },
      {
        label: 'Expense',
        groups: [
          {
            subtotal: 'Food',
            children: [
              ['Food › Groceries', 'Groceries'],
              ['Food › Restaurants', 'Restaurants'],
            ],
          },
        ],
      },
      {
        label: 'Capital',
        groups: [{ subtotal: 'Capital', children: [['Capital › Property', 'Property']] }],
      },
    ]);
  });

  it('reads the Period by quarter and by year', async () => {
    fixToday('2025-03-20');
    await dataset();

    const quarters = flat(await load(QUARTERLY));
    const years = flat(await load(YEARLY));

    const groceries = 3;
    // February 2024 is in both Periods (not in Last 12 months); the current interval is to date.
    expect(quarters.cells[groceries]).toEqual([-999, null, null, null, -39_400]);
    expect(quarters.rowTotals[groceries]).toBe(-40_399);
    expect(years.cells[groceries]).toEqual([null, null, null, -999, -39_400]);
    expect(years.rowTotals[2]).toBe(-44_899);
  });

  it.each([MONTHLY, QUARTERLY, YEARLY])(
    'opens a Drill-down behind every cell, subtotal and Total that sums to it ($preset)',
    async (view) => {
      fixToday('2025-03-20');
      await dataset();

      // 3 subtotals and 4 Categories, each with its cells and Total.
      for (const { value, href } of flat(await load(view)).linked) {
        expect(originOf(href)).toEqual({ kind: 'categoriesPerInterval', period: view });
        expect((await openDrill(t.ctx, href)).value).toBe(value);
      }
    },
  );

  it('sets apart a partial first and a to-date last Interval', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await load(presetPeriod('rolling-60-days'));

    expect(flat(card).columns.map((column) => [column.key, column.isPartial])).toEqual([
      ['2025-01', true],
      ['2025-02', false],
      ['2025-03', true],
    ]);
  });

  it('reads the page over its own Period, today ending it', async () => {
    fixToday('2025-03-20');
    await dataset();

    const { reading, today } = await loadCategoriesPerInterval(
      t.ctx,
      presetPeriod('this-year-and-last-4'),
    );

    expect(today).toBe('2025-03-20');
    expect(reading).toMatchObject({
      period: presetPeriod('this-year-and-last-4'),
      from: '2021-01-01',
      to: '2025-03-20',
      grain: 'year',
    });
  });

  it.each([MONTHLY, QUARTERLY, YEARLY])(
    'links an Average per row whose Drill-down works it out over the complete Intervals ($preset)',
    async (view) => {
      fixToday('2025-03-20');
      await dataset();

      const data = flat(await load(view));
      const hrefs = data.averageHrefs;
      const complete = data.columns.flatMap((column, c) => (column.isPartial ? [] : [c]));

      expect(hrefs).toHaveLength(data.rows.length);
      for (const [r, href] of hrefs.entries()) {
        const drill = await openDrill(t.ctx, href);
        const sum = complete.reduce((total, c) => total + (data.cells[r]![c] ?? 0), 0);
        expect(originOf(href!)).toEqual({ kind: 'categoriesPerInterval', period: view });
        expect(drill.measure).toBe('average');
        expect(drill.periodCount).toBe(complete.length);
        expect(drill.sumChfMinor ?? 0).toBe(sum);
      }
    },
  );

  it('averages Groceries over the eleven complete months of Last 12 months', async () => {
    fixToday('2025-03-20');
    await dataset();

    const data = flat(await load(MONTHLY));
    const groceries = labels(data.rows).indexOf('Food › Groceries');

    // -194.00 in January and -200.00 in February over Apr 2024 – Feb 2025: -35.82, rounded.
    expect((await openDrill(t.ctx, data.averageHrefs[groceries])).value).toBe(-3_582);
  });

  it('links no Average where the Period has no complete Interval', async () => {
    fixToday('2025-03-20');
    await dataset();

    const data = flat(await load(presetPeriod('rolling-30-days')));

    expect(data.columns.every((column) => column.isPartial)).toBe(true);
    expect(data.averageHrefs.every((href) => href === null)).toBe(true);
  });

  it('is empty when no Transaction falls in the Period', async () => {
    fixToday('2025-03-20');
    await dataset();
    vi.setSystemTime(new Date('2035-03-20T09:00:00Z'));

    const card = await load(YEARLY);

    expect(card.isEmpty).toBe(true);
    expect(flat(card).rows).toEqual([]);
  });
});
