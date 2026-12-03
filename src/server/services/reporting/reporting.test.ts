import { afterEach, describe, expect, it, vi } from 'vitest';
import { presetPeriod } from '@/lib/analytics/period';
import { drillUrl } from '@/lib/reporting/drill-link';
import { categoriesPerIntervalDrillOrigin } from '@/lib/reporting/drill-origin';
import { queryFromParams } from '@/lib/reporting/report-params';
import { openDrill, originOf } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { seedTransactions, type SeedTransaction } from '@test/support/transactions';
import { createAccount, type Account } from '../accounts';
import { createBank } from '../banks';
import { createCategory, createCategoryGroup, type Category } from '../categories';
import { editClassification, splitTransaction, type ClassificationChanges } from '../transactions';
import { listAccountBalances } from '../accounts/balances';
import { linkTransfer, splitLineSide, transactionSide, unlinkTransfer } from '../transfers';
import {
  listCellTransactions,
  MEASURES,
  runReportQuery,
  type CellRef,
  type ReportQueryInput,
} from '.';
import { reportQueryInput } from './query';

const t = setupTestDatabase();

async function account(name: string, currency = 'CHF'): Promise<Account> {
  const bank = await createBank(t.ctx, { name: `Bank ${name}` });
  return createAccount(t.ctx, {
    bankId: bank.id,
    name,
    currency,
    iban: null,
    kind: 'current',
    importFormat: 'ubs_csv',
    openingBalanceMinor: 0,
  });
}

interface Row extends SeedTransaction {
  classify?: ClassificationChanges;
}

/** Seeds Transactions and classifies the ones that say how. Returns their ids in order. */
async function seed(on: Account, rows: Row[]): Promise<string[]> {
  const ids = await seedTransactions(t.ctx.db, on, rows);
  for (const [index, row] of rows.entries()) {
    if (row.classify) await editClassification(t.ctx, ids[index]!, row.classify);
  }
  return ids;
}

/**
 * The reporting dataset, January to March 2025:
 * - UBS (CHF): salary, groceries and a groceries refund, a property purchase (Capital), a
 *   Transfer out to the EUR Account, and an unclassified Transaction.
 * - CA (EUR): groceries on a Saturday (converted at Friday's rate), a restaurant at a rate that
 *   rounds half away from zero, the Transfer's other side, and one before any EUR rate exists.
 */
async function dataset() {
  const income = await createCategoryGroup(t.ctx, { name: 'Income', type: 'income' });
  const food = await createCategoryGroup(t.ctx, { name: 'Food', type: 'expense' });
  const capital = await createCategoryGroup(t.ctx, { name: 'Capital', type: 'capital' });
  const salary = await createCategory(t.ctx, { groupId: income.id, name: 'Salary' });
  const groceries = await createCategory(t.ctx, { groupId: food.id, name: 'Groceries' });
  const restaurants = await createCategory(t.ctx, { groupId: food.id, name: 'Restaurants' });
  const property = await createCategory(t.ctx, { groupId: capital.id, name: 'Property' });
  const as = (category: Category, more: ClassificationChanges = {}): ClassificationChanges => ({
    categoryId: category.id,
    ...more,
  });

  const ubs = await account('UBS');
  const ca = await account('CA', 'EUR');
  await seedEurRates(t.ctx, [
    ['2025-01-10', '0.9400'],
    ['2025-01-13', '0.9500'],
    ['2025-02-10', '0.9301'],
    ['2025-02-21', '0.9400'],
  ]);

  const [, , , , , transferOut] = await seed(ubs, [
    {
      bookingDate: '2025-01-25',
      amountMinor: 600000,
      classify: as(salary, { payeeName: 'Employer', tagNames: ['Work'] }),
    },
    {
      bookingDate: '2025-01-10',
      amountMinor: -12000,
      classify: as(groceries, { payeeName: 'Migros', tagNames: ['Family', 'Weekly'] }),
    },
    {
      bookingDate: '2025-01-20',
      amountMinor: 2000,
      classify: as(groceries, { payeeName: 'Migros' }),
    },
    {
      bookingDate: '2025-02-03',
      amountMinor: -8000,
      classify: as(groceries, { payeeName: 'Coop', tagNames: ['Family'] }),
    },
    { bookingDate: '2025-02-15', amountMinor: -5000000, classify: as(property) },
    { bookingDate: '2025-02-20', amountMinor: -100000 },
    { bookingDate: '2025-03-01', amountMinor: -3000 },
  ]);
  const [, , transferIn] = await seed(ca, [
    { bookingDate: '2025-01-11', amountMinor: -10000, classify: as(groceries) },
    { bookingDate: '2025-02-10', amountMinor: -5000, classify: as(restaurants) },
    { bookingDate: '2025-02-22', amountMinor: 106000 },
    { bookingDate: '2025-01-05', amountMinor: -777 },
  ]);
  await linkTransfer(t.ctx, {
    sides: [transactionSide(transferOut!), transactionSide(transferIn!)],
  });

  return { ubs, ca, income, food, capital, salary, groceries, restaurants, property };
}

const Q1_2025 = { kind: 'fixed', from: '2025-01-01', to: '2025-03-31' } as const;

const keys = (headers: { key: string | null }[]) => headers.map((header) => header.key);
const labels = (headers: { label: string }[]) => headers.map((header) => header.label);

describe('run a report query', () => {
  it('builds a month × Category table in CHF with row, column and grand totals', async () => {
    const { salary, groceries, restaurants } = await dataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'category',
      measure: 'sum',
    });

    expect(keys(report.rows)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(labels(report.rows)).toEqual(['Jan 2025', 'Feb 2025', 'Mar 2025']);
    expect(keys(report.columns)).toEqual([salary.id, groceries.id, restaurants.id, null]);
    expect(labels(report.columns)).toEqual([
      'Income › Salary',
      'Food › Groceries',
      'Food › Restaurants',
      'Unclassified',
    ]);
    // Groceries in January: -120.00 + 20.00 refund + EUR -100.00 at Friday's 0.94 = -194.00.
    // Restaurants: EUR -50.00 × 0.9301 = -46.505, rounded half away from zero to -46.51.
    // The Transfer and the Capital purchase appear nowhere.
    expect(report.cells).toEqual([
      [600000, -19400, null, null],
      [null, -8000, -4651, null],
      [null, null, null, -3000],
    ]);
    expect(report.rowTotals).toEqual([580600, -12651, -3000]);
    expect(report.columnTotals).toEqual([600000, -27400, -4651, -3000]);
    expect(report.total).toBe(564949);
  });

  it('leaves out, and counts, Transactions whose Currency has no rate yet', async () => {
    await dataset();

    const report = await runReportQuery(t.ctx, { dateRange: Q1_2025 });

    // The EUR Transaction of 2025-01-05 predates the first EUR rate: it is never counted as 0.
    expect(report.unconvertedCount).toBe(1);
    expect(report.total).toBe(564949);
  });
});

describe('income, expense, Capital and Transfers', () => {
  it('splits income and expense by Category group type, without Capital or Transfers', async () => {
    await dataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'categoryGroupType',
    });

    expect(keys(report.columns)).toEqual(['income', 'expense', null]);
    expect(labels(report.columns)).toEqual(['Income', 'Expense', 'Unclassified']);
    expect(report.cells).toEqual([
      [600000, -19400, null],
      [null, -12651, null],
      [null, null, -3000],
    ]);
  });

  it('includes Capital in net cash flow, but never Transfers', async () => {
    await dataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'month',
      includeCapital: true,
    });

    // February: groceries -80.00, restaurant -46.51 and the property purchase -50 000.00.
    // The Transfer (-1 000.00 out, EUR 1 060.00 in) still counts on neither side.
    expect(report.cells).toEqual([[580600], [-5012651], [-3000]]);
    expect(report.total).toBe(-4435051);
  });

  it('reports Capital alone when filtered on the Capital type', async () => {
    const { property } = await dataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      columns: 'category',
      filters: { categoryGroupTypes: ['capital'] },
    });

    expect(keys(report.columns)).toEqual([property.id]);
    expect(report.total).toBe(-5000000);
  });
});

describe('axes', () => {
  it('groups by quarter and year, listing every period of the range', async () => {
    await dataset();

    const quarters = await runReportQuery(t.ctx, {
      dateRange: { kind: 'fixed', from: '2024-11-15', to: '2025-04-30' },
      rows: 'quarter',
    });
    const years = await runReportQuery(t.ctx, {
      dateRange: { kind: 'fixed', from: '2024-11-15', to: '2025-04-30' },
      rows: 'year',
    });

    expect(keys(quarters.rows)).toEqual(['2024-Q4', '2025-Q1', '2025-Q2']);
    expect(quarters.rows.map((row) => row.label)).toEqual(['Q4 2024', 'Q1 2025', 'Q2 2025']);
    expect(quarters.cells).toEqual([[null], [564949], [null]]);
    expect(keys(years.rows)).toEqual(['2024', '2025']);
    expect(years.rows.map((row) => row.label)).toEqual(['2024', '2025']);
    expect(years.cells).toEqual([[null], [564949]]);
  });

  it('groups by day, listing every day of the range with its ISO date', async () => {
    await dataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: { kind: 'fixed', from: '2025-01-09', to: '2025-01-12' },
      rows: 'day',
      columns: 'categoryGroupType',
    });

    expect(keys(report.rows)).toEqual(['2025-01-09', '2025-01-10', '2025-01-11', '2025-01-12']);
    expect(labels(report.rows)).toEqual([
      '9 Jan 2025',
      '10 Jan 2025',
      '11 Jan 2025',
      '12 Jan 2025',
    ]);
    expect(report.rows.map((row) => row.isPartial)).toEqual([false, false, false, false]);
    // Groceries at Migros on the 10th, and EUR -100.00 at CA on Saturday the 11th at 0.94.
    expect(report.cells).toEqual([[null], [-12000], [-9400], [null]]);
  });

  it('groups a range of several years by day, uncapped', async () => {
    await dataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: { kind: 'fixed', from: '2021-01-01', to: '2025-12-31' },
      rows: 'day',
    });

    // 2021 to 2025: 5 × 365 days and 29 February 2024.
    expect(report.rows).toHaveLength(1826);
    expect(report.rows[0]!.key).toBe('2021-01-01');
    expect(report.rows.at(-1)!.key).toBe('2025-12-31');
    expect(report.total).toBe(564949);
  });

  it('groups by Category group, Account and Currency', async () => {
    const { ubs, ca, income, food } = await dataset();

    const groups = await runReportQuery(t.ctx, { dateRange: Q1_2025, rows: 'categoryGroup' });
    const accounts = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'account',
      columns: 'currency',
    });

    expect(keys(groups.rows)).toEqual([income.id, food.id, null]);
    expect(groups.cells).toEqual([[600000], [-32051], [-3000]]);
    expect(keys(accounts.rows)).toEqual([ca.id, ubs.id]);
    expect(labels(accounts.rows)).toEqual(['Bank CA · CA', 'Bank UBS · UBS']);
    expect(keys(accounts.columns)).toEqual(['CHF', 'EUR']);
    expect(accounts.cells).toEqual([
      [null, -14051],
      [579000, null],
    ]);
  });

  it('groups by Payee, with Transactions without a Payee last', async () => {
    await dataset();

    const report = await runReportQuery(t.ctx, { dateRange: Q1_2025, rows: 'payee' });

    expect(labels(report.rows)).toEqual(['Coop', 'Employer', 'Migros', 'No Payee']);
    expect(report.cells).toEqual([[-8000], [600000], [-10000], [-17051]]);
  });

  it('counts a Transaction under each of its Tags, but once in the totals', async () => {
    await dataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'tag',
      columns: 'month',
    });

    expect(labels(report.rows)).toEqual(['Family', 'Weekly', 'Work', 'No Tag']);
    expect(report.cells).toEqual([
      [-12000, -8000, null],
      [-12000, null, null],
      [600000, null, null],
      [-7400, -4651, -3000],
    ]);
    // January: 6 000.00 - 120.00 + 20.00 - 94.00, with the Family+Weekly groceries once.
    expect(report.columnTotals).toEqual([580600, -12651, -3000]);
    expect(report.total).toBe(564949);
  });

  it('refuses the same axis on rows and columns', async () => {
    await expect(
      runReportQuery(t.ctx, { dateRange: Q1_2025, rows: 'month', columns: 'month' }),
    ).rejects.toThrow('Rows and columns must use different axes');
  });
});

describe('measures', () => {
  it('counts Transactions', async () => {
    const { groceries } = await dataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'category',
      measure: 'count',
      filters: { categoryIds: [groceries.id] },
    });

    expect(report.cells).toEqual([[3], [1], [null]]);
    expect(report.total).toBe(4);
  });

  it('averages per month over the range, and per month within each period', async () => {
    const { food } = await dataset();

    const byGroup = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'categoryGroup',
      measure: 'average',
      averagePer: 'month',
    });
    const byQuarter = await runReportQuery(t.ctx, {
      dateRange: { kind: 'fixed', from: '2025-01-01', to: '2025-04-30' },
      rows: 'quarter',
      measure: 'average',
      filters: { categoryGroupIds: [food.id] },
    });

    // Food over three months: -320.51 / 3 = -106.836…, rounded to -106.84.
    expect(byGroup.cells).toEqual([[200000], [-10684], [-1000]]);
    // Q1 has three months of the range, Q2 one (April), but no Transactions.
    expect(byQuarter.cells).toEqual([[-10684], [null]]);
    // The total divides by the four months of the range: -320.51 / 4 = -80.1275.
    expect(byQuarter.total).toBe(-8013);
  });
});

describe('date ranges', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  /** 2025-04-10 in Zurich. */
  const onApril10 = () =>
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2025-04-10T10:00:00Z') });

  it('covers the last N complete months, leaving out the current one', async () => {
    const { ubs } = await dataset();
    await seed(ubs, [{ bookingDate: '2025-04-02', amountMinor: -999 }]);
    onApril10();

    const report = await runReportQuery(t.ctx, {
      dateRange: { kind: 'last', count: 2, unit: 'month' },
      rows: 'month',
    });

    expect(report.range).toEqual({ from: '2025-02-01', to: '2025-03-31' });
    expect(report.partialPeriod).toBeNull();
    expect(keys(report.rows)).toEqual(['2025-02', '2025-03']);
    expect(report.cells).toEqual([[-12651], [-3000]]);
  });

  it('adds the current period up to today, flagged as partial, when asked', async () => {
    const { ubs } = await dataset();
    await seed(ubs, [
      { bookingDate: '2025-04-02', amountMinor: -999 },
      { bookingDate: '2025-04-11', amountMinor: -111 },
    ]);
    onApril10();

    const report = await runReportQuery(t.ctx, {
      dateRange: { kind: 'last', count: 1, unit: 'quarter', includeCurrent: true },
      rows: 'month',
    });

    expect(report.range).toEqual({ from: '2025-01-01', to: '2025-04-10' });
    expect(report.partialPeriod).toEqual({ from: '2025-04-01', to: '2025-04-10' });
    expect(report.rows.map((row) => [row.key, row.isPartial])).toEqual([
      ['2025-01', false],
      ['2025-02', false],
      ['2025-03', false],
      ['2025-04', true],
    ]);
    expect(report.cells.at(-1)).toEqual([-999]);
  });

  it('flags today, and no other day, as partial by day', async () => {
    const { ubs } = await dataset();
    await seed(ubs, [{ bookingDate: '2025-04-10', amountMinor: -999 }]);
    onApril10();

    const fixed = await runReportQuery(t.ctx, {
      dateRange: { kind: 'fixed', from: '2025-04-08', to: '2025-04-10' },
      rows: 'day',
    });
    const live = await runReportQuery(t.ctx, {
      dateRange: { kind: 'last', count: 1, unit: 'month', includeCurrent: true },
      rows: 'day',
    });

    expect(fixed.rows.map((row) => [row.key, row.isPartial])).toEqual([
      ['2025-04-08', false],
      ['2025-04-09', false],
      ['2025-04-10', true],
    ]);
    expect(fixed.cells.at(-1)).toEqual([-999]);
    expect(live.rows).toHaveLength(31 + 10);
    expect(live.rows.filter((row) => row.isPartial).map((row) => row.key)).toEqual(['2025-04-10']);
  });

  it('covers the last N complete days, or up to today when asked', async () => {
    onApril10();

    const complete = await runReportQuery(t.ctx, {
      dateRange: { kind: 'last', count: 7, unit: 'day' },
      rows: 'day',
    });
    const toDate = await runReportQuery(t.ctx, {
      dateRange: { kind: 'last', count: 7, unit: 'day', includeCurrent: true },
      rows: 'day',
    });

    expect(complete.range).toEqual({ from: '2025-04-03', to: '2025-04-09' });
    expect(complete.rows.some((row) => row.isPartial)).toBe(false);
    expect(toDate.range).toEqual({ from: '2025-04-03', to: '2025-04-10' });
    expect(toDate.partialPeriod).toEqual({ from: '2025-04-10', to: '2025-04-10' });
    expect(toDate.rows.at(-1)).toMatchObject({ key: '2025-04-10', isPartial: true });
  });

  it('covers the last N days past 120, uncapped', async () => {
    onApril10();

    const report = await runReportQuery(t.ctx, {
      dateRange: { kind: 'last', count: 400, unit: 'day' },
      rows: 'day',
    });

    // 400 complete days up to 9 April 2025: 6 March 2024 to 6 March 2025 is 365, then 35 more.
    expect(report.range).toEqual({ from: '2024-03-06', to: '2025-04-09' });
    expect(report.rows).toHaveLength(400);
  });

  it('still caps the last N months, quarters and years at 120', async () => {
    await expect(
      runReportQuery(t.ctx, { dateRange: { kind: 'last', count: 121, unit: 'month' } }),
    ).rejects.toThrow('Show at most 120 periods');
  });

  it('covers complete years and year to date', async () => {
    onApril10();

    const years = await runReportQuery(t.ctx, {
      dateRange: { kind: 'last', count: 2, unit: 'year' },
    });
    const ytd = await runReportQuery(t.ctx, { dateRange: { kind: 'yearToDate' } });

    expect(years.range).toEqual({ from: '2023-01-01', to: '2024-12-31' });
    expect(ytd.range).toEqual({ from: '2025-01-01', to: '2025-03-31' });
  });

  it('is empty in January for year to date of complete months', async () => {
    await dataset();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2025-01-20T10:00:00Z') });

    const report = await runReportQuery(t.ctx, {
      dateRange: { kind: 'yearToDate' },
      rows: 'month',
    });

    expect(report.rows).toEqual([]);
    expect(report.total).toBeNull();
  });

  it('refuses a fixed range that ends before it starts', async () => {
    await expect(
      runReportQuery(t.ctx, {
        dateRange: { kind: 'fixed', from: '2025-02-01', to: '2025-01-01' },
      }),
    ).rejects.toThrow('From must not be after To');
  });
});

/** Every cell, row total, column total and the grand total equal the sum of their list. */
/**
 * Every cell, row total, column total and the grand total of the query, under each measure:
 * the Drill-down lists exactly the Transactions behind the number (their CHF values add up to
 * its sum, their count is its count) and its headline value equals the number clicked.
 */
async function expectDrillDownConsistent(query: ReportQueryInput): Promise<void> {
  for (const measure of MEASURES) {
    const measured = { ...query, measure };
    const report = await runReportQuery(t.ctx, measured);
    const listed = async (cell: CellRef) => {
      const page = await listCellTransactions(t.ctx, measured, { ...cell, pageSize: 200 });
      const sum = page.transactions.reduce((total, item) => total + item.chfMinor, 0);
      expect(page.measure).toBe(measure);
      expect(page.sumChfMinor).toBe(page.total === 0 ? null : sum);
      expect(page.transactions).toHaveLength(page.total);
      return page.value;
    };
    for (const [r, row] of report.rows.entries()) {
      for (const [c, column] of report.columns.entries()) {
        expect(await listed({ row: row.key, column: column.key })).toBe(report.cells[r]![c]);
      }
      expect(await listed({ row: row.key })).toBe(report.rowTotals[r]);
    }
    for (const [c, column] of report.columns.entries()) {
      expect(await listed({ column: column.key })).toBe(report.columnTotals[c]);
    }
    expect(await listed({})).toBe(report.total);
  }
}

describe('drill down into a cell', () => {
  it('lists the Transactions of a cell with their CHF values', async () => {
    const { groceries } = await dataset();

    const page = await listCellTransactions(
      t.ctx,
      { dateRange: Q1_2025, rows: 'month', columns: 'category' },
      { row: '2025-01', column: groceries.id },
    );

    expect(page.total).toBe(3);
    expect(page.sumChfMinor).toBe(-19400);
    expect(
      page.transactions.map((item) => [
        item.bookingDate,
        item.accountName,
        item.amountMinor,
        item.currency,
        item.chfMinor,
        item.category?.name,
      ]),
    ).toEqual([
      ['2025-01-20', 'UBS', 2000, 'CHF', 2000, 'Groceries'],
      ['2025-01-11', 'CA', -10000, 'EUR', -9400, 'Groceries'],
      ['2025-01-10', 'UBS', -12000, 'CHF', -12000, 'Groceries'],
    ]);
  });

  it('gives an average its sum, its count and the periods it divides by', async () => {
    const { groceries } = await dataset();

    const page = await listCellTransactions(
      t.ctx,
      { dateRange: Q1_2025, rows: null, columns: 'category', measure: 'average' },
      { column: groceries.id },
    );

    // Groceries over Q1: -194.00 in January and -80.00 in February, over 3 months.
    expect(page).toMatchObject({
      measure: 'average',
      averagePer: 'month',
      total: 4,
      sumChfMinor: -27400,
      periodCount: 3,
      value: -9133,
    });
  });

  it('counts each Transaction once for the count measure', async () => {
    await dataset();

    const page = await listCellTransactions(
      t.ctx,
      { dateRange: Q1_2025, rows: 'month', measure: 'count' },
      { row: '2025-01' },
    );

    expect(page).toMatchObject({ measure: 'count', total: 4, value: 4 });
  });

  it("lists a day cell's Transactions: in CHF at their date, Transfers left out", async () => {
    await dataset();

    const saturday = await listCellTransactions(
      t.ctx,
      { dateRange: Q1_2025, rows: 'day', columns: 'categoryGroupType' },
      { row: '2025-01-11', column: 'expense' },
    );
    // The Transfer's EUR side lands on 22 February: that day has nothing to list.
    const transferDay = await listCellTransactions(
      t.ctx,
      { dateRange: Q1_2025, rows: 'day' },
      { row: '2025-02-22' },
    );

    expect(saturday.transactions.map((item) => [item.bookingDate, item.chfMinor])).toEqual([
      ['2025-01-11', -9400],
    ]);
    expect(saturday.sumChfMinor).toBe(-9400);
    expect(transferDay.total).toBe(0);
  });

  it('adds up, cell by cell, for day × Category group type', async () => {
    await dataset();
    await expectDrillDownConsistent({
      dateRange: { kind: 'fixed', from: '2025-01-09', to: '2025-01-26' },
      rows: 'day',
      columns: 'categoryGroupType',
    });
  });

  it('adds up, cell by cell, for month × Category', async () => {
    await dataset();
    await expectDrillDownConsistent({ dateRange: Q1_2025, rows: 'month', columns: 'category' });
  });

  it('adds up, cell by cell, for Tag × Payee and Capital in net cash flow', async () => {
    await dataset();
    await expectDrillDownConsistent({ dateRange: Q1_2025, rows: 'tag', columns: 'payee' });
    await expectDrillDownConsistent({
      dateRange: Q1_2025,
      rows: 'categoryGroupType',
      columns: 'quarter',
      includeCapital: true,
    });
  });

  it('counts the Transactions it leaves out for want of an FX rate, within the cell', async () => {
    await dataset();
    const query = { dateRange: Q1_2025, rows: 'month' } as const;

    const all = await listCellTransactions(t.ctx, query, {});
    const january = await listCellTransactions(t.ctx, query, { row: '2025-01' });
    const february = await listCellTransactions(t.ctx, query, { row: '2025-02' });

    // The EUR Transaction of 5 January predates every EUR rate.
    expect(all.unconvertedCount).toBe(1);
    expect(january).toMatchObject({
      unconvertedCount: 1,
      span: { from: '2025-01-01', to: '2025-01-31' },
    });
    expect(february.unconvertedCount).toBe(0);
    expect(all.span).toEqual({ from: '2025-01-01', to: '2025-03-31' });
  });

  it('pages through a cell, newest first', async () => {
    await dataset();

    const page = await listCellTransactions(
      t.ctx,
      { dateRange: Q1_2025 },
      { page: 2, pageSize: 3 },
    );

    expect(page).toMatchObject({ total: 7, page: 2, pageSize: 3, pageCount: 3 });
    expect(page.transactions.map((item) => item.bookingDate)).toEqual([
      '2025-01-25',
      '2025-01-20',
      '2025-01-11',
    ]);
    // The sum covers the whole cell, not just the page.
    expect(page.sumChfMinor).toBe(564949);
    const pastTheEnd = await listCellTransactions(t.ctx, { dateRange: Q1_2025 }, { page: 9 });
    expect(pastTheEnd).toMatchObject({ total: 7, sumChfMinor: 564949, transactions: [] });
  });

  it('lists every key of an axis but the ones named, as "Other" folds them', async () => {
    const { salary, groceries } = await dataset();
    const query = { dateRange: Q1_2025, rows: 'month', columns: 'category' } as const;
    const report = await runReportQuery(t.ctx, query);
    const others = (values: (number | null)[], left: (string | null)[]) =>
      values
        .filter((_, c) => !left.includes(report.columns[c]!.key))
        .reduce<number>((total, value) => total + (value ?? 0), 0);

    const january = await listCellTransactions(t.ctx, query, {
      row: '2025-01',
      column: { except: [salary.id] },
    });
    const allYear = await listCellTransactions(t.ctx, query, {
      column: { except: [groceries.id, null] },
    });

    expect(january.value).toBe(others(report.cells[0]!, [salary.id]));
    expect(january.transactions.reduce((total, item) => total + item.chfMinor, 0)).toBe(
      january.value,
    );
    // The "none" bucket (Unclassified) is named too, so its -30.00 stays out.
    expect(allYear.value).toBe(others(report.columnTotals, [groceries.id, null]));
    expect(allYear.transactions.every((item) => item.category !== null)).toBe(true);
  });

  it('narrows the dates of "every month but these" to the months it keeps', async () => {
    await dataset();
    const query = { dateRange: Q1_2025, rows: 'month', measure: 'average' } as const;
    const report = await runReportQuery(t.ctx, { ...query, measure: 'sum' });

    const page = await listCellTransactions(t.ctx, query, { row: { except: ['2025-03'] } });

    expect(page.span).toEqual({ from: '2025-01-01', to: '2025-02-28' });
    expect(page.periodCount).toBe(2);
    expect(page.sumChfMinor).toBe(report.rowTotals[0]! + report.rowTotals[1]!);
  });

  it('subtotals each whole period, newest first, when asked for a change', async () => {
    const { restaurants } = await dataset();
    const query = { dateRange: Q1_2025, rows: 'month', columns: 'category' } as const;

    const page = await listCellTransactions(t.ctx, query, {
      row: { except: [] },
      column: restaurants.id,
      withPeriodSubtotals: true,
      pageSize: 1,
    });
    const plain = await listCellTransactions(t.ctx, query, { column: restaurants.id });

    // Restaurants only spent in February (EUR -50.00 → -46.51); the other months count as 0.
    expect(page.subtotals).toEqual([
      { key: '2025-03', sumChfMinor: 0 },
      { key: '2025-02', sumChfMinor: -4651 },
      { key: '2025-01', sumChfMinor: 0 },
    ]);
    expect(plain.subtotals).toBeNull();
  });
});

describe('filters', () => {
  it('filters by Account, Payee, Tag, Currency and Category group type', async () => {
    const { ca } = await dataset();
    const idOf = async (table: 'payee' | 'tag', name: string) =>
      (await t.ctx.db.query<{ id: string }>(`SELECT id FROM ${table} WHERE name = $1`, [name]))
        .rows[0]!.id;
    const total = async (filters: ReportQueryInput['filters']) =>
      (await runReportQuery(t.ctx, { dateRange: Q1_2025, filters })).total;

    expect(await total({ accountIds: [ca.id] })).toBe(-14051);
    expect(await total({ payeeIds: [await idOf('payee', 'Migros')] })).toBe(-10000);
    expect(await total({ tagIds: [await idOf('tag', 'Family')] })).toBe(-20000);
    expect(await total({ currencies: ['EUR'] })).toBe(-14051);
    // Typed only: the unclassified -30.00 drops out.
    expect(await total({ categoryGroupTypes: ['income', 'expense'] })).toBe(567949);
    // Empty lists mean no filter, as an empty form submits them.
    expect(await total({ accountIds: [], currencies: [] })).toBe(564949);
  });

  it('reports Unclassified beside the Category group types asked for', async () => {
    await dataset();
    const byType = (filters: ReportQueryInput['filters']) =>
      runReportQuery(t.ctx, { dateRange: Q1_2025, columns: 'categoryGroupType', filters });

    const withUnclassified = await byType({
      categoryGroupTypes: ['expense'],
      includeUnclassified: true,
    });
    const expenseOnly = await byType({ categoryGroupTypes: ['expense'] });

    // Expense: -194.00 in January, -126.51 in February. Unclassified: the -30.00 in March.
    expect(keys(withUnclassified.columns)).toEqual(['expense', null]);
    expect(withUnclassified.columnTotals).toEqual([-32051, -3000]);
    expect(keys(expenseOnly.columns)).toEqual(['expense']);
  });

  it('reports Unclassified alone when asked for it alone', async () => {
    await dataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      columns: 'categoryGroupType',
      filters: { includeUnclassified: true },
    });

    expect(keys(report.columns)).toEqual([null]);
    expect(report.total).toBe(-3000);
  });

  it('keeps only money in, or only money out, Transfers left out', async () => {
    await dataset();
    const total = async (direction: 'in' | 'out') =>
      (await runReportQuery(t.ctx, { dateRange: Q1_2025, filters: { direction } })).total;

    // In: the salary and the Groceries refund. The Transfer's EUR side (+1 060.00) stays out.
    expect(await total('in')).toBe(602000);
    // Out: Groceries -120.00, -80.00, EUR -94.00; Restaurants EUR -46.51; the unclassified -30.00.
    expect(await total('out')).toBe(-37051);
  });

  it('counts a pending Transfer candidate with no Category as Unclassified, in and out', async () => {
    const { ubs } = await dataset();
    const post = await account('Post');
    // Opposite amounts on the same day between two own Accounts: a Transfer candidate, unconfirmed.
    await seed(ubs, [{ bookingDate: '2025-03-10', amountMinor: -50000 }]);
    await seed(post, [{ bookingDate: '2025-03-10', amountMinor: 50000 }]);
    const unclassified = async (direction: 'in' | 'out') =>
      (
        await runReportQuery(t.ctx, {
          dateRange: Q1_2025,
          filters: { includeUnclassified: true, direction },
        })
      ).total;

    expect(await unclassified('in')).toBe(50000);
    expect(await unclassified('out')).toBe(-53000);
  });
});

describe('split Transactions', () => {
  /**
   * The reporting dataset plus two split Transactions:
   * - UBS (CHF) 2025-03-05, -250.00 tagged Vacation: Groceries -150.00 tagged Renovation and
   *   Vacation again, Restaurants -120.00, and a Salary line of +20.00 (lines may have different signs).
   * - CA (EUR) 2025-02-10, EUR -30.00 at 0.9301: Groceries EUR -10.00 (CHF -9.301 → -9.30) and
   *   a Capital Property line EUR -20.00 (CHF -18.602 → -18.60).
   */
  async function splitDataset() {
    const base = await dataset();
    const { ubs, ca, salary, groceries, restaurants, property } = base;
    const [shopping] = await seed(ubs, [
      { bookingDate: '2025-03-05', amountMinor: -25000, classify: { tagNames: ['Vacation'] } },
    ]);
    await splitTransaction(t.ctx, shopping!, [
      { amountMinor: -15000, categoryId: groceries.id, tagNames: ['Renovation', 'Vacation'] },
      { amountMinor: -12000, categoryId: restaurants.id },
      { amountMinor: 2000, categoryId: salary.id },
    ]);
    const [mixed] = await seed(ca, [{ bookingDate: '2025-02-10', amountMinor: -3000 }]);
    await splitTransaction(t.ctx, mixed!, [
      { amountMinor: -1000, categoryId: groceries.id },
      { amountMinor: -2000, categoryId: property.id },
    ]);
    return { ...base, shopping: shopping!, mixed: mixed! };
  }

  it("distributes a split Transaction's amount across its lines' Categories", async () => {
    const { salary, groceries, restaurants } = await splitDataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'category',
    });

    expect(keys(report.columns)).toEqual([salary.id, groceries.id, restaurants.id, null]);
    // January is unchanged. February adds the EUR Groceries line at 0.9301 (-9.30) while its
    // Capital line stays out. March adds the three CHF lines next to the unclassified -30.00.
    expect(report.cells).toEqual([
      [600000, -19400, null, null],
      [null, -8930, -4651, null],
      [2000, -15000, -12000, -3000],
    ]);
    expect(report.total).toBe(564949 - 930 - 25000);
  });

  it("says how many of a split Transaction's lines a Drill-down counts", async () => {
    const { shopping } = await splitDataset();

    const page = await listCellTransactions(
      t.ctx,
      { dateRange: Q1_2025, rows: 'month', columns: 'categoryGroupType' },
      { row: '2025-03', column: 'expense' },
    );

    // The Groceries and Restaurants lines are expense; the Salary line is income.
    expect(
      page.transactions.map((item) => [item.id, item.chfMinor, item.countedLineCount]),
    ).toEqual([[shopping, -27000, 2]]);
    expect(page.transactions[0]!.splitLines).toHaveLength(3);
    const unsplit = await listCellTransactions(t.ctx, { dateRange: Q1_2025 }, { pageSize: 200 });
    expect(unsplit.transactions.find((item) => item.id !== shopping)?.countedLineCount).toBeNull();
  });

  it('counts each line under its own Category group type, leaving Capital lines out', async () => {
    await splitDataset();

    const byType = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'categoryGroupType',
    });
    const withCapital = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'categoryGroupType',
      includeCapital: true,
    });

    expect(keys(byType.columns)).toEqual(['income', 'expense', null]);
    expect(byType.cells).toEqual([
      [600000, -19400, null],
      [null, -13581, null],
      [2000, -27000, -3000],
    ]);
    expect(keys(withCapital.columns)).toEqual(['income', 'expense', 'capital', null]);
    // February's Capital: the -50 000.00 property purchase and the EUR -20.00 line (-18.60).
    expect(withCapital.cells[1]).toEqual([null, -13581, -5001860, null]);
  });

  it("counts a line under its own Tags plus its Transaction's Tags, once each", async () => {
    await splitDataset();
    const tagId = async (name: string) =>
      (await t.ctx.db.query<{ id: string }>('SELECT id FROM tag WHERE name = $1', [name])).rows[0]!
        .id;

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'tag',
      columns: 'month',
    });
    const taggedTotal = async (name: string) =>
      (
        await runReportQuery(t.ctx, {
          dateRange: Q1_2025,
          filters: { tagIds: [await tagId(name)] },
        })
      ).total;

    expect(labels(report.rows)).toEqual([
      'Family',
      'Renovation',
      'Vacation',
      'Weekly',
      'Work',
      'No Tag',
    ]);
    // March: Vacation covers every line of the Transaction, the Groceries line once although
    // it carries Vacation itself; Renovation only that line.
    expect(report.cells.map((row) => row[2])).toEqual([null, -15000, -25000, null, null, -3000]);
    expect(report.columnTotals[2]).toBe(-28000);
    expect(await taggedTotal('Renovation')).toBe(-15000);
    expect(await taggedTotal('Vacation')).toBe(-25000);
  });

  it('drills down to the Transactions behind the lines, once each', async () => {
    const { shopping, groceries } = await splitDataset();
    const query = { dateRange: Q1_2025, rows: 'month', columns: 'category' } as const;

    const march = await listCellTransactions(t.ctx, query, { row: '2025-03' });
    const marchGroceries = await listCellTransactions(t.ctx, query, {
      row: '2025-03',
      column: groceries.id,
    });

    // The split Transaction's three lines make one item, at the CHF value the row counted.
    expect(march).toMatchObject({ total: 2, sumChfMinor: -28000, pageCount: 1 });
    expect(march.transactions.map((item) => [item.id, item.chfMinor])).toEqual([
      [shopping, -25000],
      [expect.any(String), -3000],
    ]);
    expect(marchGroceries.transactions.map((item) => [item.id, item.chfMinor])).toEqual([
      [shopping, -15000],
    ]);
  });

  it('adds up, cell by cell, with split Transactions', async () => {
    await splitDataset();
    await expectDrillDownConsistent({ dateRange: Q1_2025, rows: 'month', columns: 'category' });
    await expectDrillDownConsistent({ dateRange: Q1_2025, rows: 'tag', columns: 'payee' });
    await expectDrillDownConsistent({
      dateRange: Q1_2025,
      rows: 'categoryGroupType',
      columns: 'currency',
      includeCapital: true,
    });
  });

  /**
   * The reporting dataset plus, on 2025-03-12, a CHF +100.00 Transaction split into Salary
   * +130.00 and a line of -30.00 left Unclassified: it was a Transfer side to a +30.00 on the
   * Savings Account, then unlinked, which leaves both with no Category.
   */
  async function unclassifiedLineDataset() {
    const base = await dataset();
    const [refund] = await seed(base.ubs, [{ bookingDate: '2025-03-12', amountMinor: 10000 }]);
    const [credit] = await seed(await account('Savings'), [
      { bookingDate: '2025-03-12', amountMinor: 3000 },
    ]);
    const split = await splitTransaction(t.ctx, refund!, [
      { amountMinor: 13000, categoryId: base.salary.id },
      { amountMinor: -3000, categoryId: base.salary.id },
    ]);
    const line = splitLineSide(split.splitLines[1]!.id);
    await linkTransfer(t.ctx, { sides: [line, transactionSide(credit!)] });
    await unlinkTransfer(t.ctx, line);
    return { ...base, refund: refund!, credit: credit! };
  }

  it("judges a line's direction by its own sign, and drills down to its Transaction once", async () => {
    const { refund, credit } = await unclassifiedLineDataset();
    const unclassified = (direction: 'in' | 'out'): ReportQueryInput => ({
      dateRange: Q1_2025,
      rows: 'month',
      filters: { includeUnclassified: true, direction },
    });

    const moneyOut = await runReportQuery(t.ctx, unclassified('out'));
    const moneyIn = await runReportQuery(t.ctx, unclassified('in'));
    const march = await listCellTransactions(t.ctx, unclassified('out'), { row: '2025-03' });

    // The CHF -30.00 of Unclassified lines in a CHF +100.00 Transaction is money out, beside
    // March's unclassified -30.00.
    expect(keys(moneyOut.rows)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(moneyOut.rowTotals).toEqual([null, null, -6000]);
    expect(moneyIn.total).toBe(3000);
    expect(moneyIn.rowTotals[2]).toBe(3000);
    expect(march).toMatchObject({ total: 2, sumChfMinor: -6000 });
    expect(march.transactions.map((item) => [item.id, item.chfMinor])).toEqual([
      [refund, -3000],
      [expect.any(String), -3000],
    ]);
    expect(
      (await listCellTransactions(t.ctx, unclassified('in'), {})).transactions.map((i) => i.id),
    ).toEqual([credit]);
    await expectDrillDownConsistent({ ...unclassified('out'), columns: 'category' });
    await expectDrillDownConsistent({
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'categoryGroupType',
      filters: { categoryGroupTypes: ['income'], includeUnclassified: true, direction: 'in' },
    });
  });

  it('carries Unclassified and the direction through the Drill-down URL and its way back', async () => {
    const { refund } = await unclassifiedLineDataset();
    const origin = categoriesPerIntervalDrillOrigin(presetPeriod('year-to-date'));
    const query = reportQueryInput.parse({
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'categoryGroupType',
      filters: { categoryGroupTypes: ['expense'], includeUnclassified: true, direction: 'out' },
    });

    const href = drillUrl({ query, origin }, { row: '2025-03', column: null });
    const page = await openDrill(t.ctx, href);

    expect(page.transactions.map((item) => [item.id, item.chfMinor])).toEqual([
      [refund, -3000],
      [expect.any(String), -3000],
    ]);
    expect(page.value).toBe(-6000);
    expect(originOf(href)).toEqual(origin);
    const params = Object.fromEntries(new URL(href, 'http://localhost').searchParams);
    expect(queryFromParams(params).filters).toEqual(query.filters);
  });

  it('drills down from a day cell to its split lines by their own Category', async () => {
    const { shopping, groceries } = await splitDataset();
    const query: ReportQueryInput = {
      dateRange: { kind: 'fixed', from: '2025-03-04', to: '2025-03-06' },
      rows: 'day',
      columns: 'category',
    };

    const report = await runReportQuery(t.ctx, query);
    const page = await listCellTransactions(t.ctx, query, {
      row: '2025-03-05',
      column: groceries.id,
    });

    const groceriesColumn = report.columns.findIndex((column) => column.key === groceries.id);
    expect(report.cells[1]![groceriesColumn]).toBe(-15000);
    expect(page.transactions.map((item) => [item.id, item.chfMinor])).toEqual([[shopping, -15000]]);
  });

  it('counts a split Transaction once in each cell and total its lines fall in', async () => {
    await splitDataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'category',
      measure: 'count',
    });

    expect(report.cells[2]).toEqual([1, 1, 1, 1]);
    // March: the split Transaction and the unclassified one.
    expect(report.rowTotals[2]).toBe(2);
    expect(report.columnTotals).toEqual([2, 6, 2, 1]);
    expect(report.total).toBe(9);
  });
});

describe('Split lines with their own Payee', () => {
  /**
   * The reporting dataset plus a UBS (CHF) 2025-03-05 -250.00 at Manor, split into Groceries
   * -150.00 at Coop, Restaurants -120.00 with no Payee of its own (so Manor's), and a Salary
   * line of +20.00 from the Employer.
   */
  async function linePayeeDataset() {
    const base = await dataset();
    const { ubs, salary, groceries, restaurants } = base;
    const payeeId = async (name: string) =>
      (await t.ctx.db.query<{ id: string }>('SELECT id FROM payee WHERE name = $1', [name]))
        .rows[0]!.id;
    const coop = await payeeId('Coop');
    const employer = await payeeId('Employer');
    const [shopping] = await seed(ubs, [
      { bookingDate: '2025-03-05', amountMinor: -25000, classify: { payeeName: 'Manor' } },
    ]);
    await splitTransaction(t.ctx, shopping!, [
      { amountMinor: -15000, categoryId: groceries.id, payeeId: coop },
      { amountMinor: -12000, categoryId: restaurants.id },
      { amountMinor: 2000, categoryId: salary.id, payeeId: employer },
    ]);
    return { ...base, shopping: shopping!, coop, employer, manor: await payeeId('Manor') };
  }

  it("puts each line under its own Payee, else its Transaction's", async () => {
    await linePayeeDataset();

    const report = await runReportQuery(t.ctx, { dateRange: Q1_2025, rows: 'payee' });

    expect(labels(report.rows)).toEqual(['Coop', 'Employer', 'Manor', 'Migros', 'No Payee']);
    expect(report.rowTotals).toEqual([-23000, 602000, -12000, -10000, -17051]);
    expect(report.total).toBe(564949 - 25000);
  });

  it("keeps exactly the lines whose Payee matches, without the Split's other lines", async () => {
    const { coop, manor, employer } = await linePayeeDataset();
    const total = async (payeeIds: string[]) =>
      (await runReportQuery(t.ctx, { dateRange: Q1_2025, filters: { payeeIds } })).total;

    expect(await total([coop])).toBe(-23000);
    expect(await total([manor])).toBe(-12000);
    expect(await total([employer, manor])).toBe(590000);
  });

  it('drills down from a Payee cell to the parent Transactions, once each', async () => {
    const { shopping, coop, manor } = await linePayeeDataset();
    const query = { dateRange: Q1_2025, rows: 'payee', columns: 'month' } as const;

    const coopCell = await listCellTransactions(t.ctx, query, { row: coop });
    const manorMarch = await listCellTransactions(t.ctx, query, { row: manor, column: '2025-03' });

    expect(coopCell.transactions.map((item) => [item.id, item.chfMinor])).toEqual([
      [shopping, -15000],
      [expect.any(String), -8000],
    ]);
    expect(manorMarch.transactions.map((item) => [item.id, item.chfMinor])).toEqual([
      [shopping, -12000],
    ]);
    await expectDrillDownConsistent({ dateRange: Q1_2025, rows: 'payee', columns: 'category' });
  });

  it('counts a split Transaction once under each Payee its lines report', async () => {
    await linePayeeDataset();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'payee',
      measure: 'count',
    });

    expect(report.rowTotals).toEqual([2, 2, 1, 2, 3]);
    expect(report.total).toBe(8);
  });
});

describe('Split lines that are Transfer sides', () => {
  /**
   * The example of spec #56: a UBS −1,500.00 split into a −1,000.00 line to savings and
   * −500.00 rent, and a +1,000.00 credit on the Savings Account.
   */
  async function aggregatedDebit() {
    const home = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
    const rent = await createCategory(t.ctx, { groupId: home.id, name: 'Rent' });
    const savings = await createCategory(t.ctx, { groupId: home.id, name: 'Savings' });
    const [debit] = await seed(await account('UBS'), [
      { bookingDate: '2025-02-10', amountMinor: -150000 },
    ]);
    const [credit] = await seed(await account('Savings'), [
      { bookingDate: '2025-02-10', amountMinor: 100000 },
    ]);
    const split = await splitTransaction(t.ctx, debit!, [
      { amountMinor: -100000, categoryId: savings.id },
      { amountMinor: -50000, categoryId: rent.id },
    ]);
    const link = () =>
      linkTransfer(t.ctx, {
        sides: [splitLineSide(split.splitLines[0]!.id), transactionSide(credit!)],
      });
    return { debit: debit!, credit: credit!, rent, link };
  }

  it('leaves the Transfer line out and keeps counting the other lines', async () => {
    const { rent, link } = await aggregatedDebit();
    await link();

    const report = await runReportQuery(t.ctx, {
      dateRange: Q1_2025,
      rows: 'month',
      columns: 'category',
      includeCapital: true,
    });

    expect(keys(report.columns)).toEqual([rent.id]);
    expect(report.cells).toEqual([[null], [-50000], [null]]);
    expect(report.total).toBe(-50000);
  });

  it('drills down to the split Transaction at the value of its other lines only', async () => {
    const { debit, link } = await aggregatedDebit();
    await link();
    const query = { dateRange: Q1_2025, rows: 'month', columns: 'category' } as const;

    const february = await listCellTransactions(t.ctx, query, { row: '2025-02' });
    const unclassified = await listCellTransactions(t.ctx, query, {
      row: '2025-02',
      column: null,
    });

    expect(february.transactions.map((item) => [item.id, item.chfMinor])).toEqual([
      [debit, -50000],
    ]);
    expect(unclassified.total).toBe(0);
  });

  it('leaves Account balances unchanged by linking and unlinking a line', async () => {
    const { credit, link } = await aggregatedDebit();
    const balances = async () =>
      (await listAccountBalances(t.ctx, { date: '2025-03-31' })).map((b) => b.balanceMinor);
    const before = await balances();

    await link();
    const linked = await balances();
    await unlinkTransfer(t.ctx, transactionSide(credit));
    const unlinked = await balances();

    expect(before).toEqual([100000, -150000]);
    expect(linked).toEqual(before);
    expect(unlinked).toEqual(before);
  });
});
