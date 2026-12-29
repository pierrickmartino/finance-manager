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
import { MONTHLY } from '@test/support/periods';
import { setupTestDatabase } from '@test/support/db';
import { DEFAULT_PERIOD, presetPeriod, type Period } from '@/lib/analytics/period';
import { createCategory, createCategoryGroup, type Category } from '../categories';
import { createRealEstate, recordValuation } from '../real-estate';
import { linkTransfer, transactionSide } from '../transfers';
import type { KeyFigure } from './key-figures';

/** Analytics' Key figures (spec #225, user stories 1-11, 28-30, 33-35; ticket #228). */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

async function categories() {
  const pay = await createCategoryGroup(t.ctx, { name: 'Income', type: 'income' });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const wealth = await createCategoryGroup(t.ctx, { name: 'Wealth', type: 'capital' });
  const as = (category: Category) => ({ categoryId: category.id });
  return {
    salary: as(await createCategory(t.ctx, { groupId: pay.id, name: 'Salary' })),
    groceries: as(await createCategory(t.ctx, { groupId: living.id, name: 'Groceries' })),
    property: as(await createCategory(t.ctx, { groupId: wealth.id, name: 'Property' })),
  };
}

/**
 * Today is 20 May 2025. Salaries of 800.00 in December 2024, 500.00 in February, 1,000.00 in
 * April and 1,200.00 in May; groceries of 400.00 in February, 200.00 in April, and 300.00 in May
 * with a 50.00 refund. In May also a property purchase (Capital), an Unclassified payment and a
 * Transfer out to savings, none of which is income or expense.
 */
async function dataset(): Promise<void> {
  const { salary, groceries, property } = await categories();
  const ubs = await seedAccount(t.ctx, 'UBS');
  await seedEarlyStart(t.ctx, ubs);
  const savings = await seedAccount(t.ctx, 'Savings');
  const ids = await seedClassified(t.ctx, ubs, [
    { bookingDate: '2024-12-20', amountMinor: 80_000, classify: salary },
    { bookingDate: '2025-02-25', amountMinor: 50_000, classify: salary },
    { bookingDate: '2025-02-11', amountMinor: -40_000, classify: groceries },
    { bookingDate: '2025-04-15', amountMinor: 100_000, classify: salary },
    { bookingDate: '2025-04-20', amountMinor: -20_000, classify: groceries },
    { bookingDate: '2025-05-05', amountMinor: -30_000, classify: groceries },
    { bookingDate: '2025-05-12', amountMinor: 5_000, classify: groceries },
    { bookingDate: '2025-05-10', amountMinor: 120_000, classify: salary },
    { bookingDate: '2025-05-08', amountMinor: -200_000, classify: property },
    { bookingDate: '2025-05-09', amountMinor: -7_000 },
    { bookingDate: '2025-05-11', amountMinor: -50_000 },
  ]);
  const [transferIn] = await seedClassified(t.ctx, savings, [
    { bookingDate: '2025-05-11', amountMinor: 50_000 },
  ]);
  await linkTransfer(t.ctx, {
    sides: [transactionSide(ids.at(-1)!), transactionSide(transferIn!)],
  });
}

/** Every booking of the dataset, on both Accounts: Net worth today. */
const NET_WORTH_TODAY =
  80_000 + 50_000 - 40_000 + 100_000 - 20_000 - 30_000 + 5_000 + 120_000 - 200_000 - 7_000;

const SINCE_APRIL: Period = { kind: 'custom', from: '2025-04-01' };
const YEAR_TO_DATE = presetPeriod('year-to-date');
/** From 1 May 2025: the dataset's April salary falls before it. */
const SINCE_MAY: Period = { kind: 'custom', from: '2025-05-01' };

const amounts = (figures: readonly KeyFigure[]) =>
  figures.map((figure) => [figure.label, figure.value]);

/** Opens a figure's link and returns what its Transactions sum to, in CHF minor units. */
async function drilled(figure: KeyFigure): Promise<number> {
  const page = await openDrill(t.ctx, figure.href);
  return page.sumChfMinor ?? 0;
}

const figuresOf = async (period: Period) =>
  (await loadSection(t.ctx, period, 'keyFigures')).figures as [KeyFigure, KeyFigure];

describe('Key figures', () => {
  it('gives Net worth today and Net cash flow over the whole Period, captioned with it', async () => {
    fixToday('2025-05-20');
    await dataset();

    const section = await loadSection(t.ctx, MONTHLY, 'keyFigures');

    // 21 May 2024 – today: 3,500.00 in, 850.00 out on groceries, the 2,000.00 property purchase
    // and the 70.00 Unclassified payment. The Transfer counts in neither.
    expect(amounts(section.figures)).toEqual([
      ['Net worth', NET_WORTH_TODAY],
      ['Net cash flow', 350_000 - 85_000 - 200_000 - 7_000],
    ]);
    expect(section.figures.map((figure) => figure.caption)).toEqual(['Today', 'Last 12 months']);
  });

  it("sums Net cash flow of the Period's intervals, its first cut short", async () => {
    fixToday('2025-05-20');
    await dataset();

    // 15 Feb – today: the February groceries (on the 11th) fall before the Period.
    const [, netCashFlow] = await figuresOf({ kind: 'custom', from: '2025-02-15' });

    expect(netCashFlow.value).toBe(18_000);
    expect(netCashFlow.sparkline.map((point) => [point.label, point.value])).toEqual([
      ['Feb 2025', 50_000],
      ['Mar 2025', 0],
      ['Apr 2025', 80_000],
      ['May 2025', -112_000],
    ]);
    expect(netCashFlow.sparkline.map((point) => point.isPartial)).toEqual([
      true,
      false,
      false,
      true,
    ]);
    expect(netCashFlow.caption).toBe('15 Feb 2025 – today');
  });

  it('opens the Transactions behind Net cash flow, and the Accounts as of today for Net worth', async () => {
    fixToday('2025-05-20');
    await dataset();

    const [netWorth, netCashFlow] = await figuresOf(MONTHLY);

    expect(netWorth.href).toMatch(/^\/accounts\?date=2025-05-20&origin=analytics&/);
    expect(await drilled(netCashFlow)).toBe(58_000);
    expect(originOf(netCashFlow.href)).toEqual({
      kind: 'analytics',
      page: { period: MONTHLY, cardPeriods: {} },
    });
  });

  it('over a custom Period and Year to date, reads them and opens their Transactions, Net worth unchanged', async () => {
    fixToday('2025-05-20');
    await dataset();

    const sinceApril = await loadSection(t.ctx, SINCE_APRIL, 'keyFigures');
    const year = await loadSection(t.ctx, YEAR_TO_DATE, 'keyFigures');

    // April and May; 2025: February too; December 2024 is in neither.
    expect(amounts(sinceApril.figures)).toEqual([
      ['Net worth', NET_WORTH_TODAY],
      ['Net cash flow', -32_000],
    ]);
    expect(amounts(year.figures)).toEqual([
      ['Net worth', NET_WORTH_TODAY],
      ['Net cash flow', -22_000],
    ]);
    expect(sinceApril.figures[1]!.caption).toBe('1 Apr 2025 – today');
    expect(year.figures[1]!.caption).toBe('Year to date');
    for (const [period, section] of [
      [SINCE_APRIL, sinceApril],
      [YEAR_TO_DATE, year],
    ] as const) {
      const [netWorth, netCashFlow] = section.figures as [KeyFigure, KeyFigure];
      expect(await drilled(netCashFlow)).toBe(netCashFlow.value);
      expect(originOf(netCashFlow.href)).toEqual({
        kind: 'analytics',
        // A custom Period is not one the page can choose: the way back is the default one.
        page: { period: period === YEAR_TO_DATE ? period : DEFAULT_PERIOD, cardPeriods: {} },
      });
      expect(netWorth.href).toMatch(/^\/accounts\?date=2025-05-20&origin=analytics&/);
    }
  });

  it("agrees with the Profit and loss statement's Net cash flow over the same Period", async () => {
    fixToday('2025-05-20');
    await dataset();

    for (const period of [MONTHLY, SINCE_APRIL, SINCE_MAY]) {
      const [, netCashFlow] = await figuresOf(period);
      const { rows } = await loadSection(t.ctx, period, 'profitAndLoss');

      expect(netCashFlow.value).toBe(rows.find((row) => row.id === 'netCashFlow')!.value);
    }
  });

  it('shows a negative Net cash flow for a Period that only spent', async () => {
    fixToday('2025-05-20');
    const { salary, groceries } = await categories();
    const ubs = await seedAccount(t.ctx, 'UBS');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2025-04-25', amountMinor: 100_000, classify: salary },
      { bookingDate: '2025-05-05', amountMinor: -30_000, classify: groceries },
    ]);

    const [, netCashFlow] = await figuresOf(SINCE_MAY);

    expect(netCashFlow.value).toBe(-30_000);
    expect(await drilled(netCashFlow)).toBe(-30_000);
  });

  it('counts each Real Estate in Net worth, its sparkline and its change', async () => {
    fixToday('2025-05-20');
    await dataset();
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2025-03-01', amountMinor: 600_000 });
    await recordValuation(t.ctx, house.id, { date: '2025-05-15', amountMinor: 650_000 });

    const [netWorth] = await figuresOf(MONTHLY);

    expect(netWorth.value).toBe(NET_WORTH_TODAY + 650_000);
    // February ends before the first Valuation; March holds the house at 6,000.00.
    const points = new Map(netWorth.sparkline.map((point) => [point.label, point.value]));
    expect([points.get('Feb 2025'), points.get('Mar 2025')]).toEqual([90_000, 90_000 + 600_000]);
    // Since 30 April: May's bookings (-1,120.00) and the house's 500.00 rise.
    expect(netWorth.change).toMatchObject({ amount: -112_000 + 50_000, label: 'vs 30 Apr' });
  });

  it('names Real Estate sold within the Period, whose Valuations moved Net worth', async () => {
    fixToday('2025-05-20');
    await dataset();
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2024-01-01', amountMinor: 600_000 });
    await recordValuation(t.ctx, house.id, { date: '2025-04-15', amountMinor: 0 });

    const [netWorth] = await figuresOf(MONTHLY);

    expect(netWorth).toMatchObject({ hasRealEstate: true, hasLifePolicies: false });
  });

  it('with no Accounts, has no Net worth to show and CHF 0 for the Period', async () => {
    fixToday('2025-05-20');

    const section = await loadSection(t.ctx, MONTHLY, 'keyFigures');

    expect(section.figures.map((figure) => [figure.label, figure.value, figure.isEmpty])).toEqual([
      ['Net worth', 0, true],
      ['Net cash flow', 0, false],
    ]);
  });

  it('with Real Estate but no Account, shows Net worth as the Real Estate value', async () => {
    fixToday('2025-05-20');
    const house = await createRealEstate(t.ctx, { name: 'House' });
    await recordValuation(t.ctx, house.id, { date: '2025-03-01', amountMinor: 600_000 });

    const [netWorth] = await figuresOf(MONTHLY);

    expect([netWorth.value, netWorth.isEmpty]).toEqual([600_000, false]);
  });

  it('flags an unconverted Transaction on Net cash flow, and an unconverted Account on Net worth', async () => {
    fixToday('2025-05-20');
    const { salary, groceries } = await categories();
    const ubs = await seedAccount(t.ctx, 'UBS');
    // No EUR rate at all: CA's balance and its purchase are left out.
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2025-05-10', amountMinor: 120_000, classify: salary },
    ]);
    await seedClassified(t.ctx, ca, [
      { bookingDate: '2025-05-12', amountMinor: -5_000, classify: groceries },
    ]);

    const [netWorth, netCashFlow] = await figuresOf(MONTHLY);

    expect(netWorth.unconverted).toEqual({ count: 1, counted: 'Account' });
    expect(netWorth.value).toBe(120_000);
    expect(netCashFlow.value).toBe(120_000);
    expect(netCashFlow.unconverted).toEqual({ count: 1, counted: 'Transaction' });
  });
});
