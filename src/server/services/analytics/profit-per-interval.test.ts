import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fixToday,
  loadSection,
  openDrill,
  originOf,
  seedAccount,
  seedClassified,
  seedEarlyStart,
} from '@test/support/analytics';
import { MONTHLY, QUARTERLY, YEARLY } from '@test/support/periods';
import { presetPeriod } from '@/lib/analytics/period';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createCategory, createCategoryGroup, type Category } from '../categories';
import { splitTransaction } from '../transactions';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import type { ProfitPerIntervalCard } from '@/lib/analytics/cards';

/**
 * Analytics' Profit per interval table (spec #170, user stories 34-37, 39, 41-44), the former
 * Income vs. expense heatmap (renamed by spec #270, ADR-0020).
 */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

/**
 * Today is 20 March 2025. A salary in January, February and March (to date); groceries with a
 * refund and an EUR purchase in January; a split purchase in February, part groceries and part
 * property (Capital); a property purchase in February; groceries in March; groceries in
 * February 2024, before Last 12 months; and a Transfer out to the EUR Account.
 */
async function dataset(): Promise<void> {
  const income = await createCategoryGroup(t.ctx, { name: 'Income', type: 'income' });
  const food = await createCategoryGroup(t.ctx, { name: 'Food', type: 'expense' });
  const capital = await createCategoryGroup(t.ctx, { name: 'Capital', type: 'capital' });
  const salary = await createCategory(t.ctx, { groupId: income.id, name: 'Salary' });
  const groceries = await createCategory(t.ctx, { groupId: food.id, name: 'Groceries' });
  const property = await createCategory(t.ctx, { groupId: capital.id, name: 'Property' });
  const as = (category: Category) => ({ categoryId: category.id });

  const ubs = await seedAccount(t.ctx, 'UBS');
  await seedEarlyStart(t.ctx, ubs);
  const ca = await seedAccount(t.ctx, 'CA', 'EUR');
  await seedEurRates(t.ctx, [['2025-01-10', '0.9400']]);

  const [, , , , , , split, , , transferOut] = await seedClassified(t.ctx, ubs, [
    { bookingDate: '2025-01-25', amountMinor: 600_000, classify: as(salary) },
    { bookingDate: '2025-02-25', amountMinor: 600_000, classify: as(salary) },
    { bookingDate: '2025-03-10', amountMinor: 300_000, classify: as(salary) },
    { bookingDate: '2025-01-10', amountMinor: -12_000, classify: as(groceries) },
    { bookingDate: '2025-01-20', amountMinor: 2_000, classify: as(groceries) },
    { bookingDate: '2025-03-05', amountMinor: -5_000, classify: as(groceries) },
    { bookingDate: '2025-02-03', amountMinor: -30_000 },
    { bookingDate: '2025-02-15', amountMinor: -500_000, classify: as(property) },
    { bookingDate: '2024-02-10', amountMinor: -999, classify: as(groceries) },
    { bookingDate: '2025-02-20', amountMinor: -100_000, classify: as(salary) },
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

/** The rows in the order the service builds them (the heatmap draws them largest first). */
const ROW_ORDER = ['income', 'expense', 'capital', 'profit', 'unclassified', 'netCashFlow'];

/**
 * The card's heatmap as a table: its column keys and partial flags, then its rows in the
 * service's order with their values (null where no Transaction falls) and totals, and every
 * figure it draws with the Drill-down that should work it out.
 */
function tableOf(card: ProfitPerIntervalCard) {
  const { columns } = card.heatmap;
  const rows = ROW_ORDER.flatMap((key) => card.heatmap.rows.filter((row) => row.key === key));
  return {
    columns,
    keys: columns.map((column) => column.key),
    rows,
    cells: rows.map((row) => row.cells.map((cell) => cell?.value ?? null)),
    rowTotals: rows.map((row) => row.total),
    linked: rows.flatMap((row) => [
      ...row.cells.flatMap((cell) => (cell ? [{ value: cell.value, href: cell.href }] : [])),
      { value: row.total, href: row.totalHref },
    ]),
  };
}

describe('Profit per interval', () => {
  it('is a heatmap card: a row per type, then Profit and Net cash flow, per interval and in Total', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'profitPerInterval');
    const data = tableOf(card);

    expect(card.name).toBe('Profit per interval');
    expect(card.isEmpty).toBe(false);
    expect(data.keys).toEqual([
      ...['2024-03', '2024-04', '2024-05', '2024-06', '2024-07', '2024-08', '2024-09'],
      ...['2024-10', '2024-11', '2024-12', '2025-01', '2025-02', '2025-03'],
    ]);
    // March 2024 is cut short at the Period's start and the current month is still running: both
    // drawn as Analytics draws a partial interval.
    expect(data.columns.map((column) => column.isPartial)).toEqual([
      true,
      ...Array<boolean>(11).fill(false),
      true,
    ]);
    const empty = Array<null>(10).fill(null);
    // Groceries in January: -120.00 + 20.00 refund + EUR -100.00 at 0.94 = -194.00. The split
    // purchase counts -200.00 under Groceries and -100.00 under Property. The Transfer counts
    // nowhere.
    expect(data.rows.map((row, r) => [row.label, data.cells[r], data.rowTotals[r]])).toEqual([
      ['Income', [...empty, 600_000, 600_000, 300_000], 1_500_000],
      ['Expense', [...empty, -19_400, -20_000, -5_000], -44_400],
      ['Capital', [...empty, null, -510_000, null], -510_000],
      ['Profit', [...empty, 580_600, 580_000, 295_000], 1_455_600],
      ['Net cash flow', [...empty, 580_600, 70_000, 295_000], 945_600],
    ]);
    // Nothing is Unclassified in the Period: no Unclassified row.
    expect(data.rows.map((row) => row.key)).not.toContain('unclassified');
  });

  it('leaves out the Capital row when nothing in the Period is booked to Capital', async () => {
    fixToday('2025-03-20');
    const income = await createCategoryGroup(t.ctx, { name: 'Income', type: 'income' });
    const salary = await createCategory(t.ctx, { groupId: income.id, name: 'Salary' });
    const ubs = await seedAccount(t.ctx, 'UBS');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2025-02-25', amountMinor: 600_000, classify: { categoryId: salary.id } },
    ]);

    const card = await loadSection(t.ctx, MONTHLY, 'profitPerInterval');

    expect(tableOf(card).rows.map((row) => row.key)).toEqual([
      'income',
      'expense',
      'profit',
      'netCashFlow',
    ]);
  });

  it('reads its Profit across the complete intervals: the best, the weakest and their average', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'profitPerInterval');

    // March 2024 (cut short) and March 2025 (to date) are left out; April to December 2024 had
    // nothing booked, so each counts as zero. Average: (580_600 + 580_000) / 11, rounded.
    expect(card.facts.map(({ label, value }) => [label, value])).toEqual([
      ['Best month: Jan 2025', 580_600],
      ['Weakest month: Apr 2024', 0],
      ['Monthly average', 105_509],
    ]);
    const [best, weakest, average] = card.facts;
    expect((await openDrill(t.ctx, best!.href!)).value).toBe(580_600);
    expect(weakest!.href).toBeNull();
    expect(average!.href).toBeNull();
  });

  it('adds an Unclassified row after Profit, and Net cash flow takes it in', async () => {
    fixToday('2025-03-20');
    await dataset();
    const home = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
    const household = await createCategory(t.ctx, { groupId: home.id, name: 'Household' });
    const postFinance = await seedAccount(t.ctx, 'PostFinance');
    const savings = await seedAccount(t.ctx, 'Savings');
    // Unclassified: a purchase in January and a refund in March; a deposit in March.
    const [, , , split] = await seedClassified(t.ctx, postFinance, [
      { bookingDate: '2025-01-12', amountMinor: -7_000 },
      { bookingDate: '2025-03-02', amountMinor: 1_500 },
      { bookingDate: '2025-03-04', amountMinor: 20_000 },
      { bookingDate: '2025-02-08', amountMinor: -50_000 },
    ]);
    // A split purchase whose first line is a Transfer to Savings: only its second line counts.
    const lines = await splitTransaction(t.ctx, split!, [
      { amountMinor: -40_000, categoryId: household.id },
      { amountMinor: -10_000, categoryId: household.id },
    ]);
    const [credit] = await seedClassified(t.ctx, savings, [
      { bookingDate: '2025-02-08', amountMinor: 40_000 },
    ]);
    await linkTransfer(t.ctx, {
      sides: [splitLineSide(lines.splitLines[0]!.id), transactionSide(credit!)],
    });

    const data = tableOf(await loadSection(t.ctx, MONTHLY, 'profitPerInterval'));

    const empty = Array<null>(10).fill(null);
    expect(data.rows.map((row, r) => [row.label, data.cells[r], data.rowTotals[r]])).toEqual([
      ['Income', [...empty, 600_000, 600_000, 300_000], 1_500_000],
      ['Expense', [...empty, -19_400, -30_000, -5_000], -54_400],
      ['Capital', [...empty, null, -510_000, null], -510_000],
      ['Profit', [...empty, 580_600, 570_000, 295_000], 1_445_600],
      ['Unclassified', [...empty, -7_000, null, 21_500], 14_500],
      ['Net cash flow', [...empty, 573_600, 60_000, 316_500], 950_100],
    ]);
    // Net cash flow per interval adds up the rows above it.
    expect(data.cells.at(-1)!.map((value) => value ?? 0)).toEqual(
      data.cells[3]!.map(
        (profit, c) => (profit ?? 0) + (data.cells[2]![c] ?? 0) + (data.cells[4]![c] ?? 0),
      ),
    );
    // Its Unclassified and Net cash flow values open the Transactions behind them.
    for (const { value, href } of data.linked) {
      expect((await openDrill(t.ctx, href)).value).toBe(value);
    }
  });

  it('shows the Unclassified row when its Transactions net to zero', async () => {
    fixToday('2025-03-20');
    await dataset();
    const postFinance = await seedAccount(t.ctx, 'PostFinance');
    // An Unclassified purchase in January and its refund the same month.
    await seedClassified(t.ctx, postFinance, [
      { bookingDate: '2025-01-12', amountMinor: -7_000 },
      { bookingDate: '2025-01-14', amountMinor: 7_000 },
    ]);

    const data = tableOf(await loadSection(t.ctx, MONTHLY, 'profitPerInterval'));

    const empty = Array<null>(10).fill(null);
    const unclassified = data.rows.findIndex((row) => row.key === 'unclassified');
    expect(data.rows.map((row) => row.key)).toEqual([
      'income',
      'expense',
      'capital',
      'profit',
      'unclassified',
      'netCashFlow',
    ]);
    expect(data.cells[unclassified]).toEqual([...empty, 0, null, null]);
    expect(data.rowTotals[unclassified]).toBe(0);
  });

  it('shows the Unclassified row when its only Transactions could not be converted', async () => {
    fixToday('2025-03-20');
    await dataset();
    // No GBP rate at all: the Unclassified payment is left out.
    const barclays = await seedAccount(t.ctx, 'Barclays', 'GBP');
    await seedClassified(t.ctx, barclays, [{ bookingDate: '2025-02-12', amountMinor: -3_000 }]);

    const data = tableOf(await loadSection(t.ctx, MONTHLY, 'profitPerInterval'));

    expect(data.rows.map((row) => row.key)).toContain('unclassified');
  });

  it('reads the Period by quarter and by year', async () => {
    fixToday('2025-03-20');
    await dataset();

    const quarters = tableOf(await loadSection(t.ctx, QUARTERLY, 'profitPerInterval'));
    const years = tableOf(await loadSection(t.ctx, YEARLY, 'profitPerInterval'));

    const expense = (data: ReturnType<typeof tableOf>) =>
      data.rows.findIndex((row) => row.key === 'expense');
    expect(quarters.keys).toEqual(['2024-Q1', '2024-Q2', '2024-Q3', '2024-Q4', '2025-Q1']);
    // February 2024 is in both Periods (not in Last 12 months); the current interval is to date.
    expect(quarters.cells[expense(quarters)]).toEqual([-999, null, null, null, -44_400]);
    expect(quarters.rowTotals[expense(quarters)]).toBe(-45_399);
    expect(years.keys).toEqual(['2021', '2022', '2023', '2024', '2025']);
    expect(years.cells[expense(years)]).toEqual([null, null, null, -999, -44_400]);
  });

  it('opens a Drill-down behind every value whose Transactions work out to it, back to Analytics', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await loadSection(t.ctx, QUARTERLY, 'profitPerInterval');

    for (const { value, href } of tableOf(card).linked) {
      expect(originOf(href)).toEqual({
        kind: 'analytics',
        page: { period: QUARTERLY, cardPeriods: {} },
      });
      expect((await openDrill(t.ctx, href)).value).toBe(value);
    }
  });

  it('pinned, reads its own Period by quarter while the page reads months, each Drill-down over it', async () => {
    fixToday('2025-03-20');
    await dataset();
    const pins = { 'profit-per-interval': 'this-year-and-last-1' } as const;

    const card = await loadSection(t.ctx, MONTHLY, 'profitPerInterval', pins);
    const data = tableOf(card);

    expect(card.isPinned).toBe(true);
    expect(card.reading).toMatchObject({
      period: presetPeriod('this-year-and-last-1'),
      from: '2024-01-01',
      grain: 'quarter',
    });
    expect(data.columns.map((column) => [column.key, column.isPartial])).toEqual([
      ['2024-Q1', false],
      ['2024-Q2', false],
      ['2024-Q3', false],
      ['2024-Q4', false],
      ['2025-Q1', true],
    ]);
    const expense = data.rows.findIndex((row) => row.key === 'expense');
    // February 2024's groceries are outside the page's Last 12 months, inside the pin.
    expect(data.cells[expense]).toEqual([-999, null, null, null, -44_400]);
    for (const { value, href } of data.linked) {
      expect(originOf(href)).toEqual({
        kind: 'analytics',
        page: { period: MONTHLY, cardPeriods: pins },
      });
      expect((await openDrill(t.ctx, href)).value).toBe(value);
    }
  });

  it('pinned, sets apart its own partial first and to-date last Intervals', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await loadSection(t.ctx, YEARLY, 'profitPerInterval', {
      'profit-per-interval': 'rolling-12-months',
    });
    const data = tableOf(card);

    // 21 March 2024 – 20 March 2025.
    expect(data.columns).toHaveLength(13);
    expect(data.columns.filter((column) => column.isPartial).map((column) => column.key)).toEqual([
      '2024-03',
      '2025-03',
    ]);
    const expense = data.rows.findIndex((row) => row.key === 'expense');
    expect(data.cells[expense]!.slice(-4)).toEqual([null, -19_400, -20_000, -5_000]);
  });

  it('unpinned, follows the page Period and says so', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await loadSection(t.ctx, YEARLY, 'profitPerInterval', {
      'income-vs-expense': 'rolling-12-months',
    });

    expect(card.isPinned).toBe(false);
    expect(card.reading).toMatchObject({ period: YEARLY, grain: 'year' });
    expect(tableOf(card).keys).toEqual(['2021', '2022', '2023', '2024', '2025']);
  });

  it('pinned, names its own Period in words for its sentence; unpinned, names none', async () => {
    fixToday('2025-03-20');
    await dataset();

    const pinned = await loadSection(t.ctx, YEARLY, 'profitPerInterval', {
      'profit-per-interval': 'rolling-12-months',
    });
    const unpinned = await loadSection(t.ctx, YEARLY, 'profitPerInterval');

    expect(pinned.periodName).toBe('Last 12 months');
    expect(unpinned.periodName).toBeNull();
  });

  it('is empty when no Transaction falls in the Period', async () => {
    fixToday('2025-03-20');

    const card = await loadSection(t.ctx, YEARLY, 'profitPerInterval');

    expect(card.isEmpty).toBe(true);
    expect(tableOf(card).rowTotals.every((total) => total === null)).toBe(true);
  });
});
