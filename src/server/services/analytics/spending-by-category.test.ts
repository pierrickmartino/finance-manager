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
import type { SpendingByCategoryCard } from '@/lib/analytics/cards';
import type { Account } from '../accounts';
import type { Category } from '../categories';

/**
 * Analytics' Spending by Category, a ring Card (spec #170, ticket #174; drawn as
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
async function dataset(names = SPENT): Promise<{ ubs: Account; salary: Category }> {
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
  return { ubs, salary };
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

/** The ring's parts, as the ring draws them: label, signed amount, share. */
const parts = (card: SpendingByCategoryCard) =>
  card.slices.map(({ label, value, share }) => ({ label, value, share }));

/** The ring's parts with how each is set apart: Unclassified, against the total. */
const marked = (card: SpendingByCategoryCard) =>
  card.slices.map(({ label, value, share, isUnclassified, isCounter }) => ({
    label,
    value,
    share,
    isUnclassified,
    isCounter,
  }));

/**
 * Opens the Drill-down behind the total and every ring part, each back to Analytics with the
 * given Card Periods and listing exactly its value. Returns those values, total first.
 */
async function opensEachLink(
  card: SpendingByCategoryCard,
  cardPeriods: Record<string, string>,
): Promise<(number | null)[]> {
  const links = [
    card.total,
    ...card.slices.map((slice) => ({ value: slice.value, href: slice.href })),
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

    expect(card.name).toBe('Spending by Category');
    expect(card.isEmpty).toBe(false);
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
    expect(card.total.value).toBe(-565_000);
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
    const { slices } = card;

    // Rent -1'000.00, Books -300.00 net of its refund, Returns +200.00 net: -1'100.00 in all,
    // the shares by magnitude, out of 1'500.00.
    expect(card.total.value).toBe(-110_000);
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

    expect(parts(card)).toEqual(expected);
  });

  describe('with money still Unclassified', () => {
    it('draws it net as the last part, every share and the total counting it', async () => {
      fixToday('2025-03-20');
      const { ubs } = await dataset(['Rent', 'Groceries']);
      // -400.00 spent and a 100.00 refund, neither identified: -300.00 net.
      await seedUnclassified(ubs, [
        ['2025-02-05', -40_000],
        ['2025-02-20', 10_000],
      ]);

      const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

      // Rent is 1'000.00 of 2'200.00 (about 45%), not of the 1'900.00 classified.
      expect(marked(card)).toEqual([
        {
          label: 'Living › Rent',
          value: -100_000,
          share: 100_000 / 220_000,
          isUnclassified: false,
          isCounter: false,
        },
        {
          label: 'Living › Groceries',
          value: -90_000,
          share: 90_000 / 220_000,
          isUnclassified: false,
          isCounter: false,
        },
        {
          label: 'Unclassified',
          value: -30_000,
          share: 30_000 / 220_000,
          isUnclassified: true,
          isCounter: false,
        },
      ]);
      expect(card.total.value).toBe(-220_000);
      // The total's Drill-down holds the Unclassified Transactions; Unclassified's adds up to it.
      expect(await opensEachLink(card, {})).toEqual([-220_000, -100_000, -90_000, -30_000]);
    });

    it('keeps it out of Other, last, in one of the 8 places, however small', async () => {
      fixToday('2025-03-20');
      const { ubs } = await dataset();
      await seedUnclassified(ubs, [['2025-02-05', -10_000]]);

      const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

      // Six Categories, then Other (Phone, Books, Gifts, Hobbies: -1'150.00), then Unclassified.
      expect(parts(card)).toEqual([
        { label: 'Living › Rent', value: -100_000, share: 100_000 / 575_000 },
        { label: 'Living › Groceries', value: -90_000, share: 90_000 / 575_000 },
        { label: 'Living › Travel', value: -80_000, share: 80_000 / 575_000 },
        { label: 'Living › Health', value: -70_000, share: 70_000 / 575_000 },
        { label: 'Living › Insurance', value: -60_000, share: 60_000 / 575_000 },
        { label: 'Living › Dining', value: -50_000, share: 50_000 / 575_000 },
        { label: 'Other', value: -115_000, share: 115_000 / 575_000 },
        { label: 'Unclassified', value: -10_000, share: 10_000 / 575_000 },
      ]);
      expect(await opensEachLink(card, {})).toEqual([
        -575_000, -100_000, -90_000, -80_000, -70_000, -60_000, -50_000, -115_000, -10_000,
      ]);
    });

    it('draws a positive net as a counter part', async () => {
      fixToday('2025-03-20');
      const { ubs } = await dataset(['Rent']);
      await seedUnclassified(ubs, [
        ['2025-02-05', -5_000],
        ['2025-02-20', 25_000],
      ]);

      const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

      expect(card.total.value).toBe(-80_000);
      expect(marked(card)).toEqual([
        {
          label: 'Living › Rent',
          value: -100_000,
          share: 100_000 / 120_000,
          isUnclassified: false,
          isCounter: false,
        },
        {
          label: 'Unclassified',
          value: 20_000,
          share: 20_000 / 120_000,
          isUnclassified: true,
          isCounter: true,
        },
      ]);
      expect(await opensEachLink(card, {})).toEqual([-80_000, -100_000, 20_000]);
    });

    it('draws no part when it nets to zero', async () => {
      fixToday('2025-03-20');
      const { ubs } = await dataset(['Rent']);
      await seedUnclassified(ubs, [
        ['2025-02-05', -5_000],
        ['2025-02-20', 5_000],
      ]);

      const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

      expect(parts(card)).toEqual([{ label: 'Living › Rent', value: -100_000, share: 1 }]);
      expect(card.total.value).toBe(-100_000);
    });

    it('counts a Transaction awaiting confirmation as a Transfer', async () => {
      fixToday('2025-03-20');
      const { ubs, salary } = await dataset(['Rent']);
      const post = await seedAccount(t.ctx, 'Post');
      // Opposite amounts on the same day between two own Accounts: a Transfer candidate, not
      // confirmed. The Post side is classified as income, so only the UBS side is Unclassified.
      await seedUnclassified(ubs, [['2025-02-05', -30_000]]);
      await seedClassified(t.ctx, post, [
        { bookingDate: '2025-02-05', amountMinor: 30_000, classify: { categoryId: salary.id } },
      ]);

      const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

      expect(parts(card)).toEqual([
        { label: 'Living › Rent', value: -100_000, share: 100_000 / 130_000 },
        { label: 'Unclassified', value: -30_000, share: 30_000 / 130_000 },
      ]);
      expect(await opensEachLink(card, {})).toEqual([-130_000, -100_000, -30_000]);
    });

    it('pinned, reads it and its Drill-down over the Card Period', async () => {
      fixToday('2025-03-20');
      const { ubs } = await dataset(['Rent']);
      // Only the March one falls in the last 30 days.
      await seedUnclassified(ubs, [
        ['2025-01-05', -40_000],
        ['2025-03-10', -25_000],
      ]);
      const pins = { 'spending-by-category': 'rolling-30-days' } as const;

      const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory', pins);

      expect(parts(card)).toEqual([
        { label: 'Living › Rent', value: -50_000, share: 50_000 / 75_000 },
        { label: 'Unclassified', value: -25_000, share: 25_000 / 75_000 },
      ]);
      expect(await opensEachLink(card, pins)).toEqual([-75_000, -50_000, -25_000]);
    });
  });

  it('is empty when nothing was spent in the Period, the salary notwithstanding', async () => {
    fixToday('2025-03-20');
    await dataset([]);

    const card = await loadSection(t.ctx, MONTHLY, 'spendingByCategory');

    expect(card.isEmpty).toBe(true);
    expect(card.total.value).toBeNull();
    expect(card.slices).toEqual([]);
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
    expect(card.total.value).toBe(-110_000);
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
