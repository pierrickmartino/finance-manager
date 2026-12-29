import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fixToday,
  loadSection,
  openDrill,
  originOf,
  seedAccount,
  seedClassified,
  seedEarlyStart,
  type ClassifiedRow,
} from '@test/support/analytics';
import { MONTHLY } from '@test/support/periods';
import { setupTestDatabase } from '@test/support/db';
import type { IncomeByCategoryCard } from '@/lib/analytics/cards';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';

/** Analytics' Income by Category: Spending by Category's twin for money in. */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

/** Income Categories with their bookings in Last 12 months. */
const INCOME: Record<string, [string, number][]> = {
  Salary: [
    ['2025-01-25', 500_000],
    ['2025-03-05', 500_000],
  ],
  Bonus: [['2025-02-08', 90_000]],
  Rental: [['2025-01-18', 80_000]],
  Dividends: [['2025-02-01', 70_000]],
  Allowance: [['2025-01-22', 60_000]],
  Interest: [['2025-03-02', 3_000]],
  Gifts: [['2025-02-14', 2_000]],
  // Paid back beyond what came in: -200.00 net, against the total. Seeded only when named.
  Corrections: [
    ['2025-02-03', 10_000],
    ['2025-02-10', -30_000],
  ],
};

const EARNED = Object.keys(INCOME).filter((name) => name !== 'Corrections');

/**
 * Today is 20 March 2025. Seeds the Categories under one income group, plus a rent with a
 * refund (Expense) and a property sale (Capital), none of which ever counts.
 */
async function dataset(names = EARNED): Promise<Account> {
  fixToday('2025-03-20');
  const pay = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const wealth = await createCategoryGroup(t.ctx, { name: 'Wealth', type: 'capital' });
  const rent = await createCategory(t.ctx, { groupId: living.id, name: 'Rent' });
  const sale = await createCategory(t.ctx, { groupId: wealth.id, name: 'Property sale' });
  const ubs = await seedAccount(t.ctx, 'UBS');
  await seedEarlyStart(t.ctx, ubs);
  const incomeRows: ClassifiedRow[] = [];
  for (const name of names) {
    const category = await createCategory(t.ctx, { groupId: pay.id, name });
    for (const [bookingDate, amountMinor] of INCOME[name]!) {
      incomeRows.push({
        bookingDate,
        amountMinor,
        rawDescription: `${name} ${bookingDate}`,
        classify: { categoryId: category.id },
      });
    }
  }
  await seedClassified(t.ctx, ubs, [
    { bookingDate: '2025-01-05', amountMinor: -50_000, classify: { categoryId: rent.id } },
    { bookingDate: '2025-01-09', amountMinor: 7_000, classify: { categoryId: rent.id } },
    { bookingDate: '2025-02-20', amountMinor: 9_000_000, classify: { categoryId: sale.id } },
    ...incomeRows,
  ]);
  return ubs;
}

/** Transactions left Unclassified on an Account, by booking date and amount. */
async function seedUnclassified(on: Account, rows: [string, number][]): Promise<void> {
  await seedClassified(
    t.ctx,
    on,
    rows.map(([bookingDate, amountMinor]) => ({
      bookingDate,
      amountMinor,
      rawDescription: `Unknown ${bookingDate} ${amountMinor}`,
    })),
  );
}

const parts = (card: IncomeByCategoryCard) =>
  card.slices.map(({ label, value, share }) => ({ label, value, share }));

/** Opens the Drill-down behind the total and every part, each listing exactly its value. */
async function opensEachLink(
  card: IncomeByCategoryCard,
  cardPeriods: Record<string, string>,
): Promise<(number | null)[]> {
  const links = [card.total, ...card.slices.map(({ value, href }) => ({ value, href }))];
  for (const { value, href } of links) {
    expect(originOf(href!)).toEqual({ kind: 'analytics', page: { period: MONTHLY, cardPeriods } });
    expect((await openDrill(t.ctx, href)).value).toBe(value);
  }
  return links.map((link) => link.value);
}

describe('Income by Category', () => {
  it('is a ring of the Income Categories alone, the 5 largest named and the rest in Other', async () => {
    await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'incomeByCategory');

    expect(card.name).toBe('Income by Category');
    expect(card.isEmpty).toBe(false);
    // Neither the rent's refund nor the property sale is income: 13'050.00 in all.
    expect(parts(card)).toEqual([
      { label: 'Pay › Salary', value: 1_000_000, share: 1_000_000 / 1_305_000 },
      { label: 'Pay › Bonus', value: 90_000, share: 90_000 / 1_305_000 },
      { label: 'Pay › Rental', value: 80_000, share: 80_000 / 1_305_000 },
      { label: 'Pay › Dividends', value: 70_000, share: 70_000 / 1_305_000 },
      { label: 'Pay › Allowance', value: 60_000, share: 60_000 / 1_305_000 },
      { label: 'Other', value: 5_000, share: 5_000 / 1_305_000 },
    ]);
    expect(await opensEachLink(card, {})).toEqual([
      1_305_000, 1_000_000, 90_000, 80_000, 70_000, 60_000, 5_000,
    ]);
  });

  it('sets a Category paid back beyond what came in against the total', async () => {
    await dataset(['Bonus', 'Corrections']);

    const card = await loadSection(t.ctx, MONTHLY, 'incomeByCategory');

    expect(card.total.value).toBe(70_000);
    expect(card.slices.map(({ label, value, isCounter }) => ({ label, value, isCounter }))).toEqual(
      [
        { label: 'Pay › Bonus', value: 90_000, isCounter: false },
        { label: 'Pay › Corrections', value: -20_000, isCounter: true },
      ],
    );
  });

  it('counts the Unclassified money in as its last part, the money out left out and never netted', async () => {
    const ubs = await dataset(['Bonus']);
    await seedUnclassified(ubs, [
      ['2025-02-05', 10_000],
      ['2025-02-21', -30_000],
    ]);

    const card = await loadSection(t.ctx, MONTHLY, 'incomeByCategory');

    // Received = Income + Unclassified money in.
    expect(parts(card)).toEqual([
      { label: 'Pay › Bonus', value: 90_000, share: 0.9 },
      { label: 'Unclassified', value: 10_000, share: 0.1 },
    ]);
    expect(card.slices.map((slice) => slice.isUnclassified)).toEqual([false, true]);
    expect(card.unclassifiedOut).toBe(-30_000);
    expect(await opensEachLink(card, {})).toEqual([100_000, 90_000, 10_000]);
  });

  it('is empty when nothing came in as income in the Period', async () => {
    await dataset([]);

    const card = await loadSection(t.ctx, MONTHLY, 'incomeByCategory');

    expect(card.isEmpty).toBe(true);
    expect(card.total.value).toBeNull();
    expect(card.slices).toEqual([]);
    expect(card.unclassifiedOut).toBe(0);
  });

  it('pinned, reads its parts and Drill-downs over its own Period and returns to the page', async () => {
    const ubs = await dataset(['Salary', 'Bonus']);
    await seedUnclassified(ubs, [
      ['2024-12-07', 40_000],
      ['2025-03-10', 25_000],
    ]);
    const pins = { 'income-by-category': 'year-to-date' } as const;

    const card = await loadSection(t.ctx, MONTHLY, 'incomeByCategory', pins);

    expect(card.isPinned).toBe(true);
    // Year to date only: December's receipt is left out, March's is in.
    expect(await opensEachLink(card, pins)).toEqual([1_115_000, 1_000_000, 90_000, 25_000]);
  });
});
