import { describe, expect, it } from 'vitest';
import type { PeriodPreset } from '@/lib/analytics/period';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { reportOf } from '@test/support/tags';
import { listCellTransactions } from '../reporting';
import { createTag } from '.';

const t = setupTestDatabase();

/** The household's first Transaction, on no Tag: All time starts on 10 Jan 2015. */
const HOUSEHOLD_START = { bookingDate: '2015-01-10', amountMinor: -100 };

type Booking = [bookingDate: string, amountMinor: number];

/** A Tag on each of `bookings`, in a household that has booked since 2015. */
async function seedTag(bookings: Booking[]): Promise<string> {
  const ubs = await seedAccount(t.ctx, 'UBS');
  const tag = await createTag(t.ctx, 'Renovation');
  await seedClassified(t.ctx, ubs, [
    HOUSEHOLD_START,
    ...bookings.map(([bookingDate, amountMinor]) => ({
      bookingDate,
      amountMinor,
      classify: { tagIds: [tag.id] },
    })),
  ]);
  return tag.id;
}

/** The trend's Intervals as `[label, net]`. */
async function trendOf(tagId: string, preset?: PeriodPreset) {
  const { trend } = await reportOf(t.ctx, tagId, preset);
  return trend.intervals.map(({ label, valueMinor }) => [label, valueMinor]);
}

/** The trend's Intervals as `[label, from, to, flags]`, the flags those set of partial and to date. */
async function cutsOf(tagId: string) {
  const { trend } = await reportOf(t.ctx, tagId);
  return trend.intervals.map(({ label, from, to, isPartial, isToDate }) => {
    const flags = [...(isPartial ? ['partial'] : []), ...(isToDate ? ['to date'] : [])];
    return [label, from, to, flags.join(', ')];
  });
}

describe('Tag trend', () => {
  it('reads a stretch within one month as that month alone, under All time', async () => {
    const trip = await seedTag([
      ['2023-07-02', -40000],
      ['2023-07-15', 5000],
    ]);

    expect((await reportOf(t.ctx, trip)).trend.intervals).toEqual([
      {
        key: '2023-07',
        label: 'Jul 2023',
        from: '2023-07-01',
        to: '2023-07-31',
        valueMinor: -35000,
        isPartial: false,
        isToDate: false,
      },
    ]);
  });

  it('keeps the empty months inside the stretch, and draws none before or after it', async () => {
    const trip = await seedTag([
      ['2023-05-31', -1000],
      ['2023-08-01', -3000],
    ]);

    expect(await trendOf(trip)).toEqual([
      ['May 2023', -1000],
      ['Jun 2023', 0],
      ['Jul 2023', 0],
      ['Aug 2023', -3000],
    ]);
  });

  it('reads a stretch reaching 13 months by month', async () => {
    const year = await seedTag([
      ['2022-01-31', -1000],
      ['2023-01-01', -2000],
    ]);
    expect(await trendOf(year)).toHaveLength(13);
  });

  it('reads a stretch reaching 14 months by quarter', async () => {
    const works = await seedTag([
      ['2022-01-31', -1000],
      ['2023-02-01', -2000],
    ]);

    expect(await trendOf(works)).toEqual([
      ['Q1 2022', -1000],
      ['Q2 2022', 0],
      ['Q3 2022', 0],
      ['Q4 2022', 0],
      ['Q1 2023', -2000],
    ]);
  });

  it('reads a stretch reaching 37 months by quarter still', async () => {
    const car = await seedTag([
      ['2020-01-31', -1000],
      ['2023-01-01', -2000],
    ]);

    const quarters = await trendOf(car);
    expect(quarters).toHaveLength(13);
    expect(quarters[0]).toEqual(['Q1 2020', -1000]);
    expect(quarters[12]).toEqual(['Q1 2023', -2000]);
  });

  it('reads a stretch reaching 38 months by year', async () => {
    const works = await seedTag([
      ['2020-01-31', -1000],
      ['2023-02-01', -2000],
    ]);

    expect(await trendOf(works)).toEqual([
      ['2020', -1000],
      ['2021', 0],
      ['2022', 0],
      ['2023', -2000],
    ]);
  });

  it('reads about two years by quarter, adding the months of each', async () => {
    const works = await seedTag([
      ['2022-02-10', -1000],
      ['2022-03-10', -500],
      ['2023-01-05', 200],
      ['2023-11-20', -4000],
    ]);

    expect(await trendOf(works)).toEqual([
      ['Q1 2022', -1500],
      ['Q2 2022', 0],
      ['Q3 2022', 0],
      ['Q4 2022', 0],
      ['Q1 2023', 200],
      ['Q2 2023', 0],
      ['Q3 2023', 0],
      ['Q4 2023', -4000],
    ]);
  });

  it('reads a longer stretch by year', async () => {
    const car = await seedTag([
      ['2018-12-31', -1000],
      ['2022-01-01', -2000],
      ['2022-12-31', -500],
    ]);

    expect(await trendOf(car)).toEqual([
      ['2018', -1000],
      ['2019', 0],
      ['2020', 0],
      ['2021', 0],
      ['2022', -2500],
    ]);
  });

  it('keeps an Interval at an end of the stretch whose amounts net to zero', async () => {
    const trip = await seedTag([
      ['2023-05-03', -700],
      ['2023-05-20', 700],
      ['2023-06-01', -100],
    ]);

    expect(await trendOf(trip)).toEqual([
      ['May 2023', 0],
      ['Jun 2023', -100],
    ]);
  });

  it('sets an Interval apart by the Period’s own limits only', async () => {
    const car = await seedTag([
      ['2024-03-15', -9999],
      ['2024-03-25', -1000],
      ['2024-05-15', -1500],
      ['2025-03-20', -2000],
    ]);

    // The Period cuts March 2024 short and today cuts March 2025.
    const { intervals } = (await reportOf(t.ctx, car, 'rolling-12-months')).trend;
    expect(intervals).toHaveLength(13);
    expect(intervals[0]).toMatchObject({
      key: '2024-03',
      from: '2024-03-21',
      to: '2024-03-31',
      valueMinor: -1000,
      isPartial: true,
      isToDate: false,
    });
    expect(intervals.at(-1)).toMatchObject({
      key: '2025-03',
      from: '2025-03-01',
      to: '2025-03-20',
      valueMinor: -2000,
      isPartial: true,
      isToDate: true,
    });
    expect(intervals.slice(1, -1).some((interval) => interval.isPartial)).toBe(false);
  });

  it('sets the quarter the Period starts within apart as partial', async () => {
    const early = await seedTag([
      ['2015-02-01', -1000],
      ['2016-06-30', -2000],
    ]);

    expect(await cutsOf(early)).toEqual([
      ['Q1 2015', '2015-01-10', '2015-03-31', 'partial'],
      ['Q2 2015', '2015-04-01', '2015-06-30', ''],
      ['Q3 2015', '2015-07-01', '2015-09-30', ''],
      ['Q4 2015', '2015-10-01', '2015-12-31', ''],
      ['Q1 2016', '2016-01-01', '2016-03-31', ''],
      ['Q2 2016', '2016-04-01', '2016-06-30', ''],
    ]);
  });

  it('sets the current quarter apart as to date', async () => {
    const current = await seedTag([
      ['2023-10-31', -1000],
      ['2025-03-20', -2000],
    ]);

    const cuts = await cutsOf(current);
    expect(cuts[0]).toEqual(['Q4 2023', '2023-10-01', '2023-12-31', '']);
    expect(cuts.at(-1)).toEqual(['Q1 2025', '2025-01-01', '2025-03-20', 'partial, to date']);
  });

  it('sets apart the year the Period starts within and the current one', async () => {
    const house = await seedTag([
      ['2015-02-01', -1000],
      ['2025-03-20', -2000],
    ]);

    const cuts = await cutsOf(house);
    expect(cuts).toHaveLength(11);
    expect(cuts[0]).toEqual(['2015', '2015-01-10', '2015-12-31', 'partial']);
    expect(cuts[1]).toEqual(['2016', '2016-01-01', '2016-12-31', '']);
    expect(cuts.slice(1, -1).every(([, , , flags]) => flags === '')).toBe(true);
    expect(cuts.at(-1)).toEqual(['2025', '2025-01-01', '2025-03-20', 'partial, to date']);
  });

  it('adds up to the Tag total, and each bar to its Drill-down', async () => {
    const works = await seedTag([
      ['2022-02-10', -1000],
      ['2022-03-10', -500],
      ['2023-01-05', 200],
      ['2023-11-20', -4000],
    ]);
    const { totalMinor, trend } = await reportOf(t.ctx, works);

    expect(totalMinor).toBe(-5300);
    expect(trend.intervals.reduce((sum, { valueMinor }) => sum + valueMinor, 0)).toBe(-5300);
    const drilled = await Promise.all(
      trend.intervals.map(async ({ key }) => {
        const { value } = await listCellTransactions(t.ctx, trend.query, { row: key });
        return value ?? 0;
      }),
    );
    expect(drilled).toEqual([-1500, 0, 0, 0, 200, 0, 0, -4000]);
  });

  it('has no Interval for a Tag with nothing in the Period', async () => {
    const old = await seedTag([['2020-05-01', -4000]]);

    expect(await trendOf(old, 'year-to-date')).toEqual([]);
  });
});
