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
import type { CapitalDirection, CapitalMovementsCard } from '@/lib/analytics/cards';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';

/** Analytics' Capital movements: the Capital of its Period, out and in, by Category and Interval. */

const t = setupTestDatabase();

afterEach(() => {
  vi.useRealTimers();
});

type Bookings = Record<string, [string, number][]>;

/** A flat bought and another sold in one Category, a notary partly refunded, a pension buy-in. */
const WEALTH: Bookings = {
  Property: [
    ['2025-01-15', -8_000_000],
    ['2025-01-20', 30_000_000],
  ],
  Notary: [
    ['2025-01-16', -500_000],
    ['2025-03-03', 20_000],
  ],
  'Pension buy-in': [['2024-11-05', -1_500_000]],
};

/**
 * Today is 20 March 2025. Seeds the Capital Categories under one group, plus a salary, a rent and
 * an Unclassified payment, none of which ever counts.
 */
async function dataset(bookings: Bookings = WEALTH): Promise<Account> {
  fixToday('2025-03-20');
  const pay = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const wealth = await createCategoryGroup(t.ctx, { name: 'Wealth', type: 'capital' });
  const salary = await createCategory(t.ctx, { groupId: pay.id, name: 'Salary' });
  const rent = await createCategory(t.ctx, { groupId: living.id, name: 'Rent' });
  const ubs = await seedAccount(t.ctx, 'UBS');
  await seedEarlyStart(t.ctx, ubs);
  await seedClassified(t.ctx, ubs, [
    { bookingDate: '2025-01-25', amountMinor: 500_000, classify: { categoryId: salary.id } },
    { bookingDate: '2025-01-05', amountMinor: -50_000, classify: { categoryId: rent.id } },
    { bookingDate: '2025-02-05', amountMinor: -70_000 },
  ]);
  for (const [name, rows] of Object.entries(bookings)) {
    const category = await createCategory(t.ctx, { groupId: wealth.id, name });
    await seedClassified(
      t.ctx,
      ubs,
      rows.map(([bookingDate, amountMinor]) => ({
        bookingDate,
        amountMinor,
        rawDescription: `${name} ${bookingDate} ${amountMinor}`,
        classify: { categoryId: category.id },
      })),
    );
  }
  return ubs;
}

/** Each Category's total and share one way, in the Card's order. */
const side = (card: CapitalMovementsCard, direction: CapitalDirection) =>
  card.series.flatMap(({ label, [direction]: flow }) =>
    flow ? [{ label, total: flow.total, share: flow.share }] : [],
  );

/** A Category's amounts one way by Interval, those with something booked. */
const booked = (card: CapitalMovementsCard, label: string, direction: CapitalDirection) =>
  card.series
    .find((series) => series.label === label)!
    [direction]!.cells.flatMap(({ value }, i) =>
      value === 0 ? [] : [[card.intervals[i]!.key, value]],
    );

/** Every figure of the Card with the signed amount its Drill-down must sum to. */
const links = (card: CapitalMovementsCard) => [
  card.net,
  { value: -(card.out.value ?? 0), href: card.out.href },
  ...(card.in.value ? [card.in] : []),
  ...card.series.flatMap((series) =>
    (
      [
        ['out', -1],
        ['in', 1],
      ] as const
    ).flatMap(([direction, sign]) => {
      const flow = series[direction];
      if (!flow) return [];
      return [{ value: flow.total, href: flow.href }, ...flow.cells]
        .filter(({ value }) => value !== 0)
        .map(({ value, href }) => ({ value: sign * value, href }));
    }),
  ),
];

describe('Capital movements', () => {
  it('never nets money in against money out within a Category', async () => {
    await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'capitalMovements');

    expect(card.name).toBe('Capital movements');
    expect(card.isEmpty).toBe(false);
    // Largest total movement first; positive both ways, each share of its own direction.
    expect(side(card, 'out')).toEqual([
      { label: 'Wealth › Property', total: 8_000_000, share: 0.8 },
      { label: 'Wealth › Pension buy-in', total: 1_500_000, share: 0.15 },
      { label: 'Wealth › Notary', total: 500_000, share: 0.05 },
    ]);
    expect(side(card, 'in')).toEqual([
      { label: 'Wealth › Property', total: 30_000_000, share: 30_000_000 / 30_020_000 },
      { label: 'Wealth › Notary', total: 20_000, share: 20_000 / 30_020_000 },
    ]);
    expect(card.out.value).toBe(10_000_000);
    expect(card.in.value).toBe(30_020_000);
  });

  it('nets to the Profit and loss’s Capital over the same Period', async () => {
    await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'capitalMovements');
    const statement = await loadSection(t.ctx, MONTHLY, 'profitAndLoss');

    expect(card.net.value).toBe(20_020_000);
    expect(statement.rows.find((row) => row.id === 'capital')!.value).toBe(card.net.value);
  });

  it('places each Category’s amounts in their Interval, both ways in the same one', async () => {
    await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'capitalMovements');

    expect(card.intervals).toHaveLength(13);
    expect(card.intervals.at(-1)).toMatchObject({ key: '2025-03', isPartial: true });
    expect(booked(card, 'Wealth › Property', 'out')).toEqual([['2025-01', 8_000_000]]);
    expect(booked(card, 'Wealth › Property', 'in')).toEqual([['2025-01', 30_000_000]]);
    expect(booked(card, 'Wealth › Pension buy-in', 'out')).toEqual([['2024-11', 1_500_000]]);
  });

  it('opens from every figure the Transactions that sum to it, back to Analytics', async () => {
    await dataset();

    const card = await loadSection(t.ctx, MONTHLY, 'capitalMovements');

    const all = links(card);
    // Net, out, in; then five Category totals and the amount of each in its one Interval.
    expect(all).toHaveLength(13);
    for (const { value, href } of all) {
      expect(originOf(href)).toEqual({
        kind: 'analytics',
        page: { period: MONTHLY, cardPeriods: {} },
      });
      expect((await openDrill(t.ctx, href)).value).toBe(value);
    }
  });

  it('names the five largest Categories and folds the rest into Other, each still told apart', async () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];
    await dataset({
      ...Object.fromEntries(
        names.map((name, i): [string, [string, number][]] => [
          name,
          [['2025-02-03', -(9 - i) * 10_000]],
        ]),
      ),
      // Folded too: small, and in both directions.
      J: [
        ['2025-01-07', -3_000],
        ['2025-02-07', 4_000],
      ],
    });

    const card = await loadSection(t.ctx, MONTHLY, 'capitalMovements');

    expect(card.series.map(({ label, slot }) => [label, slot])).toEqual([
      ...names.slice(0, 5).map((name, i) => [`Wealth › ${name}`, i]),
      ['Other', null],
    ]);
    const other = card.series.at(-1)!;
    expect(other.out!.total).toBe(103_000);
    expect(other.in!.total).toBe(4_000);
    expect(
      other.folded!.map((part) => [part.label, part.out?.total ?? null, part.in?.total ?? null]),
    ).toEqual([
      ['Wealth › F', 40_000, null],
      ['Wealth › G', 30_000, null],
      ['Wealth › H', 20_000, null],
      ['Wealth › I', 10_000, null],
      ['Wealth › J', 3_000, 4_000],
    ]);
    for (const { value, href } of links(card)) {
      expect((await openDrill(t.ctx, href)).value).toBe(value);
    }
  });

  it('is empty when nothing was booked to Capital in the Period', async () => {
    await dataset({ Property: [['2022-01-15', -8_000_000]] });

    const card = await loadSection(t.ctx, MONTHLY, 'capitalMovements');

    expect(card.isEmpty).toBe(true);
    expect(card.series).toEqual([]);
  });

  it('pinned, is read over its own Period and returns to the page', async () => {
    await dataset();
    const pins = { 'capital-movements': 'year-to-date' } as const;

    const card = await loadSection(t.ctx, MONTHLY, 'capitalMovements', pins);

    expect(card.isPinned).toBe(true);
    // November's buy-in falls outside the year.
    expect(card.out.value).toBe(8_500_000);
    expect(originOf(card.net.href)).toEqual({
      kind: 'analytics',
      page: { period: MONTHLY, cardPeriods: pins },
    });
  });
});
