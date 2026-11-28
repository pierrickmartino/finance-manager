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
import { presetPeriod } from '@/lib/analytics/period';
import { setupTestDatabase } from '@test/support/db';
import { createCategory, createCategoryGroup } from '../categories';
import { readCard } from '@/lib/reporting/card';
import { ringSlices } from '@/lib/reporting/ring';
import type { AnalyticsCard } from './figures';

/**
 * Analytics' Spending by Category, the Dashboard's ring card (spec #170, ticket #174; drawn as
 * a ring by spec #293, ticket #294).
 */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

/** Expense Categories with their bookings in Last 12 months, and a salary that never counts. */
const SPENDING: Record<string, [string, number][]> = {
  Rent: [
    ['2025-01-05', -50_000],
    ['2025-03-05', -50_000],
  ],
  Groceries: [
    ['2025-01-12', -40_000],
    ['2025-02-12', -50_000],
  ],
  Travel: [['2025-02-08', -80_000]],
  Health: [['2025-01-18', -70_000]],
  Insurance: [['2025-02-01', -60_000]],
  Dining: [
    ['2025-01-22', -30_000],
    ['2025-02-22', -20_000],
  ],
  Phone: [['2025-03-02', -40_000]],
  // -450.00 with a 150.00 refund: 300.00, so it ranks below Phone (400.00), not above.
  Books: [
    ['2025-02-14', -45_000],
    ['2025-02-16', 15_000],
  ],
  Gifts: [['2025-01-25', -25_000]],
  Hobbies: [
    ['2025-01-28', -12_000],
    ['2025-03-08', -8_000],
  ],
  // Refunded beyond what it cost: +200.00 net, against the total. Seeded only when named.
  Returns: [
    ['2025-02-03', -10_000],
    ['2025-02-10', 30_000],
  ],
};

/** The ten Categories that only spend (net of refunds). */
const SPENT = Object.keys(SPENDING).filter((name) => name !== 'Returns');

/** Today is 20 March 2025. Seeds the Categories under one expense group, plus a salary. */
async function dataset(names = SPENT): Promise<void> {
  const food = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const pay = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
  const salary = await createCategory(t.ctx, { groupId: pay.id, name: 'Salary' });
  const ubs = await seedAccount(t.ctx, 'UBS');
  await seedEarlyStart(t.ctx, ubs);
  const rows: ClassifiedRow[] = [
    { bookingDate: '2025-01-25', amountMinor: 900_000, classify: { categoryId: salary.id } },
  ];
  for (const name of names) {
    const category = await createCategory(t.ctx, { groupId: food.id, name });
    for (const [bookingDate, amountMinor] of SPENDING[name]!) {
      rows.push({
        bookingDate,
        amountMinor,
        rawDescription: `${name} ${bookingDate}`,
        classify: { categoryId: category.id },
      });
    }
  }
  await seedClassified(t.ctx, ubs, rows);
}

const money = String;

/** The ring's parts, as the Dashboard's ring draws them: label, signed amount, share. */
const parts = (card: AnalyticsCard) =>
  ringSlices(card.data!).map(({ label, value, share }) => ({ label, value, share }));

/**
 * Opens the Drill-down behind the total and every ring part, each back to Analytics with the
 * given Card Periods and listing exactly its value. Returns those values, total first.
 */
async function opensEachLink(
  card: AnalyticsCard,
  cardPeriods: Record<string, string>,
): Promise<(number | null)[]> {
  const links = [
    { value: card.data!.total, href: card.data!.hrefs.total },
    ...ringSlices(card.data!).map((slice) => ({ value: slice.value, href: slice.href })),
  ];
  for (const { value, href } of links) {
    expect(originOf(href!)).toEqual({ kind: 'analytics', page: { period: MONTHLY, cardPeriods } });
    expect((await openDrill(t.ctx, href)).value).toBe(value);
  }
  return links.map((link) => link.value);
}

describe('Spending by Category', () => {
  it('is a ring of the Expense Categories over the whole Period, the 7 largest named and the rest in Other', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');
    const reading = readCard(card, money);

    expect(card.name).toBe('Spending by Category');
    expect(card.isEmpty).toBe(false);
    expect(reading.kind).toBe('ring');
    // One part per Category over the whole Period: a single Total column, no Intervals.
    expect(card.data!.columns.map((column) => column.key)).toEqual([null]);
    // All spending: -5'650.00. Books (-300.00 net of its refund), Gifts and Hobbies fold into
    // Other, drawn last.
    expect(parts(card)).toEqual([
      { label: 'Living › Rent', value: -100_000, share: 100_000 / 565_000 },
      { label: 'Living › Groceries', value: -90_000, share: 90_000 / 565_000 },
      { label: 'Living › Travel', value: -80_000, share: 80_000 / 565_000 },
      { label: 'Living › Health', value: -70_000, share: 70_000 / 565_000 },
      { label: 'Living › Insurance', value: -60_000, share: 60_000 / 565_000 },
      { label: 'Living › Dining', value: -50_000, share: 50_000 / 565_000 },
      { label: 'Living › Phone', value: -40_000, share: 40_000 / 565_000 },
      { label: 'Other', value: -75_000, share: 75_000 / 565_000 },
    ]);
    expect(card.data!.total).toBe(-565_000);
    // The ring's share sentence; no heaviest or lightest month, no monthly average.
    expect(reading.lead).toMatchObject({
      headline: '18% sits in Living › Rent',
      detail: '-100000 of -565000',
    });
    expect(reading.facts).toEqual([]);
  });

  it('opens a Drill-down behind the total and every part, Other included, back to Analytics', async () => {
    fixToday('2025-03-20');
    await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

    // The total, the seven named Categories and Other (Books, Gifts and Hobbies: -750.00).
    expect(await opensEachLink(card, {})).toEqual([
      -565_000, -100_000, -90_000, -80_000, -70_000, -60_000, -50_000, -40_000, -75_000,
    ]);
  });

  it('nets a refund within its Category; a Category refunded beyond its spending goes against the total', async () => {
    fixToday('2025-03-20');
    await dataset(['Rent', 'Books', 'Returns']);

    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');
    const slices = ringSlices(card.data!);

    // Rent -1'000.00, Books -300.00 net of its refund, Returns +200.00 net: -1'100.00 in all,
    // the shares by magnitude, out of 1'500.00.
    expect(card.data!.total).toBe(-110_000);
    expect(
      slices.map(({ label, value, share, isCounter }) => ({ label, value, share, isCounter })),
    ).toEqual([
      { label: 'Living › Rent', value: -100_000, share: 100_000 / 150_000, isCounter: false },
      { label: 'Living › Books', value: -30_000, share: 30_000 / 150_000, isCounter: false },
      { label: 'Living › Returns', value: 20_000, share: 20_000 / 150_000, isCounter: true },
    ]);
    for (const slice of slices) {
      expect((await openDrill(t.ctx, slice.href)).value).toBe(slice.value);
    }
  });

  it.each([
    { names: ['Rent'], expected: [{ label: 'Living › Rent', value: -100_000, share: 1 }] },
    {
      names: ['Rent', 'Groceries'],
      expected: [
        { label: 'Living › Rent', value: -100_000, share: 100_000 / 190_000 },
        { label: 'Living › Groceries', value: -90_000, share: 90_000 / 190_000 },
      ],
    },
  ])('is still a ring with only $names', async ({ names, expected }) => {
    fixToday('2025-03-20');
    await dataset(names);

    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

    expect(readCard(card, money).kind).toBe('ring');
    expect(parts(card)).toEqual(expected);
  });

  it('is empty when nothing was spent in the Period, the salary notwithstanding', async () => {
    fixToday('2025-03-20');
    await dataset([]);

    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

    expect(card.isEmpty).toBe(true);
    expect(card.data!.total).toBeNull();
    expect(ringSlices(card.data!)).toEqual([]);
  });

  it('pinned, reads its parts, total and Drill-downs over its own Period and returns to the page', async () => {
    fixToday('2025-03-20');
    await dataset(['Rent', 'Dining', 'Phone']);
    const pins = { 'spending-by-category': 'rolling-30-days' } as const;

    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory', pins);

    expect(card.isPinned).toBe(true);
    expect(card.reading).toMatchObject({
      period: presetPeriod('rolling-30-days'),
      to: '2025-03-20',
    });
    // The last 30 days only: Rent's March half, Phone, Dining's February 22nd.
    expect(parts(card)).toEqual([
      { label: 'Living › Rent', value: -50_000, share: 50_000 / 110_000 },
      { label: 'Living › Phone', value: -40_000, share: 40_000 / 110_000 },
      { label: 'Living › Dining', value: -20_000, share: 20_000 / 110_000 },
    ]);
    expect(card.data!.total).toBe(-110_000);
    await opensEachLink(card, pins);
  });

  it('unpinned, reads the page Period and says so', async () => {
    fixToday('2025-03-20');
    await dataset(['Rent']);

    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

    expect(card.isPinned).toBe(false);
    expect(card.reading).toMatchObject({ period: MONTHLY, from: '2024-03-21' });
  });

  it('pinned, names its own Period in words for its sentence; unpinned, names none', async () => {
    fixToday('2025-03-20');
    await dataset(['Rent']);

    const pinned = await loadSection(t.ctx, MONTHLY, 'spendingByCategory', {
      'spending-by-category': 'this-year-and-last-1',
    });
    const unpinned = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

    expect(pinned.periodName).toBe('Since 2024');
    expect(unpinned.periodName).toBeNull();
  });
});
