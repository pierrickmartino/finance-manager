import { describe, expect, it } from 'vitest';
import type { PeriodPreset } from '@/lib/analytics/period';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { expenseCategory, reportOf, TODAY } from '@test/support/tags';
import { createCategory, createCategoryGroup } from '../categories';
import { splitTransaction } from '../transactions';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import { createTag, listTagTotals } from '.';

const t = setupTestDatabase();

/** A Tag's total and Transactions as the Tags list shows them. */
async function listedTotalOf(tagId: string, preset: PeriodPreset = 'all-time') {
  const totals = await listTagTotals(t.ctx, TODAY, preset);
  const found = totals.find((total) => total.tagId === tagId);
  if (!found) throw new Error(`No Tag total for ${tagId}`);
  return { totalMinor: found.totalMinor, transactionCount: found.transactionCount };
}

describe('Tag totals', () => {
  it('nets a Tag over All time, a refund reducing it, with the money out and in behind it', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const trip = await createTag(t.ctx, 'Vacation 2023');
    const tagged = { tagIds: [trip.id] };
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2023-07-02', amountMinor: -40000, classify: tagged },
      { bookingDate: '2023-07-05', amountMinor: -8000, classify: tagged },
      { bookingDate: '2023-08-20', amountMinor: 5000, classify: tagged },
      { bookingDate: '2023-08-21', amountMinor: -99999 },
    ]);

    expect(await reportOf(t.ctx, trip.id)).toMatchObject({
      totalMinor: -43000,
      outMinor: -48000,
      inMinor: 5000,
      transactionCount: 3,
    });
    expect(await listedTotalOf(trip.id)).toEqual({ totalMinor: -43000, transactionCount: 3 });
  });

  it('counts only the days of a chosen Period', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const car = await createTag(t.ctx, 'Car');
    const tagged = { tagIds: [car.id] };
    await seedClassified(t.ctx, ubs, [
      // The day before the Period starts, its first and last days, and the day after today.
      { bookingDate: '2024-03-20', amountMinor: -70000, classify: tagged },
      { bookingDate: '2024-03-21', amountMinor: -1000, classify: tagged },
      { bookingDate: '2025-03-20', amountMinor: 300, classify: tagged },
      { bookingDate: '2025-03-21', amountMinor: -80000, classify: tagged },
    ]);

    expect(await reportOf(t.ctx, car.id, 'rolling-12-months')).toMatchObject({
      totalMinor: -700,
      outMinor: -1000,
      inMinor: 300,
      transactionCount: 2,
    });
    expect(await listedTotalOf(car.id, 'rolling-12-months')).toEqual({
      totalMinor: -700,
      transactionCount: 2,
    });
  });

  it('converts each EUR amount to CHF at the FX rate of its own date', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    const trip = await createTag(t.ctx, 'Rome');
    const tagged = { tagIds: [trip.id] };
    await seedEurRates(t.ctx, [
      ['2024-09-10', '0.9400'],
      ['2024-09-20', '0.9800'],
    ]);
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-09-01', amountMinor: -1000, classify: tagged },
    ]);
    await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-09-10', amountMinor: -10000, classify: tagged },
      { bookingDate: '2024-09-20', amountMinor: 5000, classify: tagged },
    ]);

    // CHF -10.00, EUR -100.00 at 0.94 and EUR 50.00 at 0.98.
    expect(await reportOf(t.ctx, trip.id)).toMatchObject({
      totalMinor: -5500,
      outMinor: -10400,
      inMinor: 4900,
    });
    expect((await listedTotalOf(trip.id)).totalMinor).toBe(-5500);
  });

  it('counts Capital and Unclassified amounts', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const renovation = await createTag(t.ctx, 'Renovation');
    const capital = await createCategoryGroup(t.ctx, { name: 'Capital', type: 'capital' });
    const property = await createCategory(t.ctx, { groupId: capital.id, name: 'Property' });
    await seedClassified(t.ctx, ubs, [
      {
        bookingDate: '2024-12-01',
        amountMinor: -5000000,
        classify: { tagIds: [renovation.id], categoryId: property.id },
      },
      { bookingDate: '2024-12-02', amountMinor: -1500, classify: { tagIds: [renovation.id] } },
    ]);

    expect((await reportOf(t.ctx, renovation.id)).totalMinor).toBe(-5001500);
    expect((await listedTotalOf(renovation.id)).totalMinor).toBe(-5001500);
  });

  it('counts only the Split lines carrying the Tag, out and in by their own sign', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const works = await expenseCategory(t.ctx);
    const renovation = await createTag(t.ctx, 'Renovation');
    const [invoice] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-07-02', amountMinor: -40000 },
    ]);
    await splitTransaction(t.ctx, invoice!, [
      { amountMinor: -20000, categoryId: works.id, tagNames: ['Renovation'] },
      { amountMinor: -15000, categoryId: works.id, tagNames: ['Renovation'] },
      { amountMinor: -10000, categoryId: works.id },
      { amountMinor: 5000, categoryId: works.id, tagNames: ['Renovation'] },
    ]);

    expect(await reportOf(t.ctx, renovation.id)).toMatchObject({
      totalMinor: -30000,
      outMinor: -35000,
      inMinor: 5000,
      transactionCount: 1,
    });
    expect(await listedTotalOf(renovation.id)).toEqual({
      totalMinor: -30000,
      transactionCount: 1,
    });
  });

  it('counts every line of a split Transaction carrying the Tag, once when a line has it too', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const works = await expenseCategory(t.ctx);
    const trip = await createTag(t.ctx, 'Vacation 2024');
    const [stay] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-07-02', amountMinor: -40000, classify: { tagIds: [trip.id] } },
    ]);
    await splitTransaction(t.ctx, stay!, [
      { amountMinor: -30000, categoryId: works.id, tagNames: ['Vacation 2024'] },
      { amountMinor: -10000, categoryId: works.id },
    ]);

    expect(await reportOf(t.ctx, trip.id)).toMatchObject({
      totalMinor: -40000,
      outMinor: -40000,
      inMinor: 0,
      transactionCount: 1,
    });
    expect((await listedTotalOf(trip.id)).totalMinor).toBe(-40000);
  });

  it('leaves out tagged Transfers and Split lines that are Transfer sides', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const savings = await seedAccount(t.ctx, 'Savings');
    const works = await expenseCategory(t.ctx);
    const renovation = await createTag(t.ctx, 'Renovation');
    const tagged = { tagIds: [renovation.id] };
    const [out, billAndSaving] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-10-01', amountMinor: -50000, classify: tagged },
      { bookingDate: '2024-10-15', amountMinor: -150000, classify: tagged },
    ]);
    const [into, lineInto] = await seedClassified(t.ctx, savings, [
      { bookingDate: '2024-10-01', amountMinor: 50000 },
      { bookingDate: '2024-10-15', amountMinor: 100000 },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(out!), transactionSide(into!)] });
    const split = await splitTransaction(t.ctx, billAndSaving!, [
      { amountMinor: -100000, categoryId: works.id },
      { amountMinor: -50000, categoryId: works.id },
    ]);
    await linkTransfer(t.ctx, {
      sides: [splitLineSide(split.splitLines[0]!.id), transactionSide(lineInto!)],
    });

    // Only the -500.00 line that is no Transfer side.
    expect(await reportOf(t.ctx, renovation.id)).toMatchObject({
      totalMinor: -50000,
      outMinor: -50000,
      inMinor: 0,
      transactionCount: 1,
    });
    expect(await listedTotalOf(renovation.id)).toEqual({
      totalMinor: -50000,
      transactionCount: 1,
    });
  });

  it('counts a Transaction under each of its Tags', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const trip = await createTag(t.ctx, 'Trip');
    const kids = await createTag(t.ctx, 'Kids');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-07-02', amountMinor: -900, classify: { tagIds: [trip.id, kids.id] } },
    ]);

    expect((await listedTotalOf(trip.id)).totalMinor).toBe(-900);
    expect((await listedTotalOf(kids.id)).totalMinor).toBe(-900);
  });

  it('has no total for an unused Tag or one with nothing in the Period, unlike one netting zero', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const unused = await createTag(t.ctx, 'Unused');
    const old = await createTag(t.ctx, 'Old');
    const evened = await createTag(t.ctx, 'Evened out');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2023-05-01', amountMinor: -4000, classify: { tagIds: [old.id] } },
      { bookingDate: '2025-02-01', amountMinor: -700, classify: { tagIds: [evened.id] } },
      { bookingDate: '2025-02-02', amountMinor: 700, classify: { tagIds: [evened.id] } },
    ]);

    for (const tag of [unused, old]) {
      expect(await reportOf(t.ctx, tag.id, 'year-to-date')).toMatchObject({
        totalMinor: null,
        outMinor: 0,
        inMinor: 0,
        transactionCount: 0,
      });
      expect(await listedTotalOf(tag.id, 'year-to-date')).toEqual({
        totalMinor: null,
        transactionCount: 0,
      });
    }
    expect((await reportOf(t.ctx, old.id)).totalMinor).toBe(-4000);
    expect((await reportOf(t.ctx, evened.id, 'year-to-date')).totalMinor).toBe(0);
    expect((await listedTotalOf(evened.id, 'year-to-date')).totalMinor).toBe(0);
  });

  it('gives each Tag its net by month, however long the Period', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const trip = await createTag(t.ctx, 'Trip');
    const tagged = { tagIds: [trip.id] };
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2021-05-01', amountMinor: -100 },
      { bookingDate: '2023-07-02', amountMinor: -4000, classify: tagged },
      { bookingDate: '2023-07-20', amountMinor: 1000, classify: tagged },
      { bookingDate: '2024-02-01', amountMinor: -700, classify: tagged },
    ]);

    const [total] = await listTagTotals(t.ctx, TODAY, 'all-time');
    const booked = total!.intervals.filter(({ valueMinor }) => valueMinor !== 0);
    expect(total!.intervals[0]!.key).toBe('2021-05');
    expect(booked.map(({ key, valueMinor }) => [key, valueMinor])).toEqual([
      ['2023-07', -3000],
      ['2024-02', -700],
    ]);
  });

  it('says which months are booked, one whose amounts cancel out included', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const trip = await createTag(t.ctx, 'Trip');
    const tagged = { tagIds: [trip.id] };
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-01-02', amountMinor: -4000, classify: tagged },
      { bookingDate: '2024-02-02', amountMinor: -100 },
      { bookingDate: '2024-03-02', amountMinor: -500, classify: tagged },
      { bookingDate: '2024-03-20', amountMinor: 500, classify: tagged },
    ]);

    const [total] = await listTagTotals(t.ctx, TODAY, 'all-time');
    expect(total!.bookedKeys).toEqual(['2024-01', '2024-03']);
  });

  it('has no total before any Transaction exists', async () => {
    const tag = await createTag(t.ctx, 'First');

    expect((await reportOf(t.ctx, tag.id)).totalMinor).toBeNull();
    expect((await listedTotalOf(tag.id)).totalMinor).toBeNull();
  });

  it('rejects an unknown Tag', async () => {
    await expect(reportOf(t.ctx, '00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});
