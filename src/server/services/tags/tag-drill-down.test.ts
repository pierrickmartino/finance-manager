import { describe, expect, it } from 'vitest';
import type { PeriodPreset } from '@/lib/analytics/period';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createCategory, createCategoryGroup } from '../categories';
import { listCellTransactions } from '../reporting';
import { splitTransaction } from '../transactions';
import { linkTransfer, transactionSide } from '../transfers';
import { createTag, getTagReport } from '.';

const t = setupTestDatabase();

const TODAY = '2025-03-20';

/** Each figure's Drill-down: its value, and what each Transaction listed counts, newest first. */
async function drillsOf(tagId: string, preset: PeriodPreset = 'all-time') {
  const { queries } = await getTagReport(t.ctx, TODAY, preset, tagId);
  const drill = async (query: (typeof queries)['total']) => {
    const { value, transactions } = await listCellTransactions(t.ctx, query, {});
    return { value, counted: transactions.map((transaction) => transaction.chfMinor) };
  };
  return {
    total: await drill(queries.total),
    out: await drill(queries.out),
    in: await drill(queries.in),
  };
}

describe('Tag Drill-downs', () => {
  it('open the Transactions behind the total, the money out and the money in of the Period', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const trip = await createTag(t.ctx, 'Trip');
    const tagged = { tagIds: [trip.id] };
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-12-31', amountMinor: -70000, classify: tagged },
      { bookingDate: '2025-01-01', amountMinor: -40000, classify: tagged },
      { bookingDate: '2025-02-05', amountMinor: 5000, classify: tagged },
      { bookingDate: '2025-02-06', amountMinor: -99 },
    ]);

    expect(await getTagReport(t.ctx, TODAY, 'year-to-date', trip.id)).toMatchObject({
      totalMinor: -35000,
      outMinor: -40000,
      inMinor: 5000,
    });
    expect(await drillsOf(trip.id, 'year-to-date')).toEqual({
      total: { value: -35000, counted: [5000, -40000] },
      out: { value: -40000, counted: [-40000] },
      in: { value: 5000, counted: [5000] },
    });
  });

  it('show only the counted part of a split Transaction, by each line’s own sign', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const group = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
    const works = await createCategory(t.ctx, { groupId: group.id, name: 'Works' });
    const renovation = await createTag(t.ctx, 'Renovation');
    const [invoice] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-07-02', amountMinor: -40000 },
    ]);
    await splitTransaction(t.ctx, invoice!, [
      { amountMinor: -35000, categoryId: works.id, tagNames: ['Renovation'] },
      { amountMinor: -10000, categoryId: works.id },
      { amountMinor: 5000, categoryId: works.id, tagNames: ['Renovation'] },
    ]);

    expect(await drillsOf(renovation.id)).toEqual({
      total: { value: -30000, counted: [-30000] },
      out: { value: -35000, counted: [-35000] },
      in: { value: 5000, counted: [5000] },
    });
  });

  it('include Capital, Unclassified and converted EUR amounts, but no Transfer side', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const savings = await seedAccount(t.ctx, 'Savings');
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    const capital = await createCategoryGroup(t.ctx, { name: 'Capital', type: 'capital' });
    const property = await createCategory(t.ctx, { groupId: capital.id, name: 'Property' });
    const renovation = await createTag(t.ctx, 'Renovation');
    const tagged = { tagIds: [renovation.id] };
    await seedEurRates(t.ctx, [['2024-12-03', '0.9400']]);
    const [, , moved] = await seedClassified(t.ctx, ubs, [
      {
        bookingDate: '2024-12-01',
        amountMinor: -5000000,
        classify: { ...tagged, categoryId: property.id },
      },
      { bookingDate: '2024-12-02', amountMinor: -1500, classify: tagged },
      { bookingDate: '2024-12-04', amountMinor: -50000, classify: tagged },
    ]);
    await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-12-03', amountMinor: -10000, classify: tagged },
    ]);
    const [into] = await seedClassified(t.ctx, savings, [
      { bookingDate: '2024-12-04', amountMinor: 50000 },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(moved!), transactionSide(into!)] });

    const behind = { value: -5010900, counted: [-9400, -1500, -5000000] };
    expect(await drillsOf(renovation.id)).toEqual({
      total: behind,
      out: behind,
      in: { value: null, counted: [] },
    });
  });
});
