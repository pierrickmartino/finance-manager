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
import { linkTransfer, splitLineSide, transactionSide, unlinkTransfer } from '../transfers';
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
async function dataset(): Promise<{ salary: Category }> {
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
  return { salary };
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
  // Expense reads positive (ADR-0033); its Drill-downs give what was booked, the other sign.
  const booked = sections.flatMap((section) =>
    section.groups.flatMap((group) =>
      [group.subtotal, ...group.children].map(() => (section.label === 'Expense' ? -1 : 1)),
    ),
  );
  return {
    columns,
    keys: columns.map((column) => column.key),
    rows,
    cells: rows.map((row) => row.cells.map((cell) => cell?.value ?? null)),
    rowTotals: rows.map((row) => row.total),
    averageHrefs: rows.map((row) => row.averageHref),
    booked,
    linked: rows.flatMap((row, r) => [
      ...row.cells.flatMap((cell) =>
        cell ? [{ value: cell.value * booked[r]!, href: cell.href }] : [],
      ),
      { value: row.total === null ? null : row.total * booked[r]!, href: row.totalHref },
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
    expect(data.columns[0]).toMatchObject({
      key: '2024-03',
      isPartial: true,
      fullLabel: 'Mar 2024 (partial)',
    });
    expect(data.columns.at(-1)).toMatchObject({
      key: '2025-03',
      isPartial: true,
      fullLabel: 'Mar 2025 to date',
    });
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
    // Groceries in January: -120.00 + 20.00 refund + EUR -100.00 at 0.94 = -194.00, read as
    // 194.00 spent (ADR-0033). The split purchase counts 200.00 under Groceries and -100.00 under
    // Property (Capital keeps its sign as booked); the Transfer counts nowhere.
    expect(data.rows.slice(2, 5).map((_, r) => [data.cells[r + 2], data.rowTotals[r + 2]])).toEqual(
      [
        [[...empty, 19_400, 20_000, 4_500], 43_900],
        [[...empty, 19_400, 20_000, null], 39_400],
        [[...empty, null, null, 4_500], 4_500],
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
    expect(quarters.cells[groceries]).toEqual([999, null, null, null, 39_400]);
    expect(quarters.rowTotals[groceries]).toBe(40_399);
    expect(years.cells[groceries]).toEqual([null, null, null, 999, 39_400]);
    expect(years.rowTotals[2]).toBe(44_899);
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

  it('splits the Period by the Interval chosen, every Drill-down leading back with it', async () => {
    fixToday('2025-03-20');
    await dataset();

    const view = await loadCategoriesPerInterval(t.ctx, YEARLY, 'month');
    const data = flat(await view.table);

    expect(view.reading.grain).toBe('month');
    expect(data.keys.slice(-3)).toEqual(['2025-01', '2025-02', '2025-03']);
    for (const { value, href } of data.linked) {
      expect(originOf(href)).toEqual({
        kind: 'categoriesPerInterval',
        period: YEARLY,
        interval: 'month',
      });
      expect((await openDrill(t.ctx, href)).value).toBe(value);
    }
  });

  it('reads by the grain the Period gives when the Interval chosen would make one column', async () => {
    fixToday('2025-03-20');
    await dataset();

    const view = await loadCategoriesPerInterval(t.ctx, presetPeriod('year-to-date'), 'year');

    expect(view.reading.grain).toBe('month');
    expect(view.offeredIntervals).toEqual(['month']);
    // Its Drill-downs lead back with no Interval: none applied here.
    const [first] = flat(await view.table).linked;
    expect(originOf(first!.href)).toEqual({
      kind: 'categoriesPerInterval',
      period: presetPeriod('year-to-date'),
    });
  });

  it('sets apart a partial first and a to-date last Interval', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await load(MONTHLY);

    // 21 March 2024 – 20 March 2025.
    const { columns } = flat(card);
    expect(columns).toHaveLength(13);
    expect(columns.filter((column) => column.isPartial).map((column) => column.key)).toEqual([
      '2024-03',
      '2025-03',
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
        const shown = complete.reduce((total, c) => total + (data.cells[r]![c] ?? 0), 0);
        const sum = 0 + shown * data.booked[r]!;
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
    // January alone, still running.
    fixToday('2025-01-20');
    await dataset();

    const data = flat(await load(presetPeriod('year-to-date')));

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

  describe('what is still Unclassified', () => {
    /**
     * The dataset plus, on the UBS Account, an unknown charge of 50.00 and an unknown refund of
     * 20.00 in January, and in March a CHF +100.00 Transaction split into Salary +130.00 and a
     * line of -30.00 left Unclassified: it was a Transfer side to a +30.00 on the Savings
     * Account, then unlinked, which leaves both with no Category.
     */
    async function unclassifiedDataset() {
      const salary = (await dataset()).salary.id;
      const ubs = await seedAccount(t.ctx, 'UBS 2');
      const [, , refund] = await seedClassified(t.ctx, ubs, [
        { bookingDate: '2025-01-15', amountMinor: -5_000 },
        { bookingDate: '2025-01-18', amountMinor: 2_000 },
        { bookingDate: '2025-03-12', amountMinor: 10_000 },
      ]);
      const [credit] = await seedClassified(t.ctx, await seedAccount(t.ctx, 'Savings'), [
        { bookingDate: '2025-03-12', amountMinor: 3_000 },
      ]);
      const split = await splitTransaction(t.ctx, refund!, [
        { amountMinor: 13_000, categoryId: salary },
        { amountMinor: -3_000, categoryId: salary },
      ]);
      const line = splitLineSide(split.splitLines[1]!.id);
      await linkTransfer(t.ctx, { sides: [line, transactionSide(credit!)] });
      await unlinkTransfer(t.ctx, line);
      return { refund: refund!, credit: credit! };
    }

    it('follows Capital with a money in row and a money out row, a charge and a refund apart', async () => {
      fixToday('2025-03-20');
      await unclassifiedDataset();

      const { heatmap } = await load(MONTHLY);
      const section = heatmap.unclassified!;
      const empty = Array<null>(10).fill(null);

      expect(heatmap.sections.map((s) => s.label)).toEqual(['Income', 'Expense', 'Capital']);
      expect(section.label).toBe('Unclassified');
      expect(section.rows.map((row) => [row.label, row.name])).toEqual([
        ['Unclassified › Money in', 'Money in'],
        ['Unclassified › Money out', 'Money out'],
      ]);
      // January's charge and refund do not cancel out; March's -30.00 line is money out though
      // its Transaction is +100.00, and the +30.00 it was linked to is money in.
      expect(
        section.rows.map((row) => [row.cells.map((c) => c?.value ?? null), row.total]),
      ).toEqual([
        [[...empty, 2_000, null, 3_000], 5_000],
        [[...empty, 5_000, null, 3_000], 8_000],
      ]);
      // The heading is its label alone: the rows carry the figures.
      expect(section).not.toHaveProperty('total');
      expect(section).not.toHaveProperty('average');
      // Salary still counts the whole +130.00 line, and nothing else changes.
      expect(heatmap.sections[0]!.groups[0]!.children[0]!.total).toBe(913_000);
    });

    it('drills down from the money out row to the split Transaction once', async () => {
      fixToday('2025-03-20');
      const { refund } = await unclassifiedDataset();

      const moneyOut = (await load(MONTHLY)).heatmap.unclassified!.rows[1]!;
      const march = await openDrill(t.ctx, moneyOut.cells.at(-1)!.href);

      expect(march.value).toBe(-3_000);
      expect(march.transactions.map((item) => [item.id, item.chfMinor])).toEqual([
        [refund, -3_000],
      ]);
    });

    it.each([MONTHLY, QUARTERLY, YEARLY])(
      'opens a Drill-down behind every Unclassified cell, Total and Average that gives it ($preset)',
      async (view) => {
        fixToday('2025-03-20');
        await unclassifiedDataset();

        const { rows } = (await load(view)).heatmap.unclassified!;
        // Money out reads positive (ADR-0033); its Drill-downs give what was booked.
        const booked = (row: (typeof rows)[number], value: number | null) =>
          value === null || row.name !== 'Money out' ? value : -value;
        const linked = rows.flatMap((row) => [
          ...row.cells.flatMap((cell) =>
            cell ? [{ value: booked(row, cell.value), href: cell.href }] : [],
          ),
          { value: booked(row, row.total), href: row.totalHref },
          { value: booked(row, row.average), href: row.averageHref },
        ]);

        // Two rows, each with a cell or more, its Total and its Average.
        expect(linked.length).toBeGreaterThanOrEqual(6);
        for (const { value, href } of linked) {
          expect(originOf(href!)).toEqual({ kind: 'categoriesPerInterval', period: view });
          expect((await openDrill(t.ctx, href)).value).toBe(value);
        }
      },
    );

    it('hides a row with nothing in the Period', async () => {
      fixToday('2025-03-20');
      await dataset();
      await seedClassified(t.ctx, await seedAccount(t.ctx, 'UBS 2'), [
        { bookingDate: '2025-02-15', amountMinor: -5_000 },
      ]);

      const { rows } = (await load(MONTHLY)).heatmap.unclassified!;

      expect(rows.map((row) => row.name)).toEqual(['Money out']);
    });

    it('has no Unclassified section without Unclassified money', async () => {
      fixToday('2025-03-20');
      await dataset();

      expect((await load(MONTHLY)).heatmap.unclassified).toBeNull();
    });

    it('is not empty when the Period holds only Unclassified money', async () => {
      fixToday('2025-03-20');
      await seedClassified(t.ctx, await seedAccount(t.ctx, 'UBS'), [
        { bookingDate: '2025-02-15', amountMinor: 4_000 },
      ]);

      const card = await load(MONTHLY);

      expect(card.isEmpty).toBe(false);
      expect(card.heatmap.sections).toEqual([]);
      expect(card.heatmap.unclassified!.rows.map((row) => [row.name, row.total])).toEqual([
        ['Money in', 4_000],
      ]);
    });
  });
});
