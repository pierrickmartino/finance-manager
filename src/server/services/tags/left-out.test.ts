import { describe, expect, it } from 'vitest';
import type { PeriodPreset } from '@/lib/analytics/period';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createCategory, createCategoryGroup } from '../categories';
import { splitTransaction } from '../transactions';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import { createTag, getTagReport } from '.';

/** What a Tag total leaves out over the Period: tagged Transfer sides, and amounts with no FX rate. */

const t = setupTestDatabase();

/** The tests' today: Last 12 months is 21 Mar 2024 to 20 Mar 2025. */
const TODAY = '2025-03-20';

async function leftOutOf(tagId: string, preset: PeriodPreset = 'all-time') {
  const { transferSideCount, unconvertedCount } = (await getTagReport(t.ctx, TODAY, preset, tagId))
    .leftOut;
  return { transferSideCount, unconvertedCount };
}

/** An Expense Category, for Split lines. */
async function expenseCategory() {
  const group = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
  return createCategory(t.ctx, { groupId: group.id, name: 'Works' });
}

describe('what a Tag total leaves out', () => {
  it('counts nothing when every tagged amount is in the total', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    const trip = await createTag(t.ctx, 'Rome');
    const tagged = { tagIds: [trip.id] };
    await seedEurRates(t.ctx, [['2024-09-10', '0.9400']]);
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-09-01', amountMinor: -1000, classify: tagged },
    ]);
    await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-09-10', amountMinor: -10000, classify: tagged },
    ]);

    expect(await leftOutOf(trip.id)).toEqual({ transferSideCount: 0, unconvertedCount: 0 });
  });

  it('counts the tagged Transfer sides of the Period, whole Transactions and Split lines alike', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const savings = await seedAccount(t.ctx, 'Savings');
    const works = await expenseCategory();
    const renovation = await createTag(t.ctx, 'Renovation');
    const tagged = { tagIds: [renovation.id] };
    const [before, both, taggedDebit, lineDebit, untagged] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-03-20', amountMinor: -70000, classify: tagged },
      { bookingDate: '2024-03-21', amountMinor: -50000, classify: tagged },
      { bookingDate: '2024-10-15', amountMinor: -150000, classify: tagged },
      { bookingDate: '2024-11-15', amountMinor: -90000 },
      { bookingDate: '2024-12-15', amountMinor: -30000 },
    ]);
    const [beforeIn, bothIn, taggedIn, lineIn, untaggedIn] = await seedClassified(t.ctx, savings, [
      { bookingDate: '2024-03-20', amountMinor: 70000 },
      { bookingDate: '2024-03-21', amountMinor: 50000, classify: tagged },
      { bookingDate: '2024-10-15', amountMinor: 100000 },
      { bookingDate: '2024-11-15', amountMinor: 60000 },
      { bookingDate: '2024-12-15', amountMinor: 30000 },
    ]);
    // Before the Period; both sides tagged; neither tagged.
    for (const [from, to] of [
      [before, beforeIn],
      [both, bothIn],
      [untagged, untaggedIn],
    ]) {
      await linkTransfer(t.ctx, { sides: [transactionSide(from!), transactionSide(to!)] });
    }
    // A Transfer line of a tagged Transaction, also tagged itself: one side.
    const wholeTagged = await splitTransaction(t.ctx, taggedDebit!, [
      { amountMinor: -100000, categoryId: works.id, tagIds: [renovation.id] },
      { amountMinor: -50000, categoryId: works.id },
    ]);
    // A Transfer line carrying the Tag its Transaction doesn't.
    const lineTagged = await splitTransaction(t.ctx, lineDebit!, [
      { amountMinor: -60000, categoryId: works.id, tagIds: [renovation.id] },
      { amountMinor: -30000, categoryId: works.id },
    ]);
    for (const [split, credit] of [
      [wholeTagged, taggedIn],
      [lineTagged, lineIn],
    ] as const) {
      await linkTransfer(t.ctx, {
        sides: [splitLineSide(split.splitLines[0]!.id), transactionSide(credit!)],
      });
    }

    expect(await leftOutOf(renovation.id, 'rolling-12-months')).toEqual({
      transferSideCount: 4,
      unconvertedCount: 0,
    });
    expect((await leftOutOf(renovation.id)).transferSideCount).toBe(5);
  });

  it('counts the Transactions of the Period with no FX rate, a split one once, Transfers aside', async () => {
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    const livret = await seedAccount(t.ctx, 'Livret', 'EUR');
    const works = await expenseCategory();
    const trip = await createTag(t.ctx, 'Rome');
    const tagged = { tagIds: [trip.id] };
    await seedEurRates(t.ctx, [['2025-03-01', '0.9400']]);
    const [, , lines, moved] = await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-03-20', amountMinor: -70000, classify: tagged },
      { bookingDate: '2024-03-21', amountMinor: -1000, classify: tagged },
      { bookingDate: '2024-09-10', amountMinor: -6000 },
      { bookingDate: '2024-09-12', amountMinor: -20000, classify: tagged },
      { bookingDate: '2025-03-01', amountMinor: -500, classify: tagged },
    ]);
    const [movedIn] = await seedClassified(t.ctx, livret, [
      { bookingDate: '2024-09-12', amountMinor: 20000 },
    ]);
    await splitTransaction(t.ctx, lines!, [
      { amountMinor: -3000, categoryId: works.id, tagIds: [trip.id] },
      { amountMinor: -2000, categoryId: works.id, tagIds: [trip.id] },
      { amountMinor: -1000, categoryId: works.id },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(moved!), transactionSide(movedIn!)] });

    expect(await leftOutOf(trip.id, 'rolling-12-months')).toEqual({
      transferSideCount: 1,
      unconvertedCount: 2,
    });
    expect((await leftOutOf(trip.id)).unconvertedCount).toBe(3);
  });
});
