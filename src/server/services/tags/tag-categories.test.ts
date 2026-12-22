import { describe, expect, it } from 'vitest';
import type { PeriodPreset } from '@/lib/analytics/period';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createCategory, createCategoryGroup } from '../categories';
import { listCellTransactions } from '../reporting';
import { splitTransaction } from '../transactions';
import { createTag, getTagReport } from '.';

const t = setupTestDatabase();

const TODAY = '2025-03-20';

/** The rows as the pane shows them: each Category's name and its net. */
async function rowsOf(tagId: string, preset: PeriodPreset = 'all-time') {
  const { categories } = await getTagReport(t.ctx, TODAY, preset, tagId);
  return categories.map(({ label, totalMinor }) => [label, totalMinor]);
}

/** Expense Categories of one group, "Home", in the order asked. */
async function homeCategories<const Names extends readonly string[]>(...names: Names) {
  const group = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
  const ids: string[] = [];
  for (const name of names) {
    ids.push((await createCategory(t.ctx, { groupId: group.id, name })).id);
  }
  return ids;
}

describe('A Tag’s Categories', () => {
  it('run from most money out to most money in, Unclassified last, and add up to the total', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    const [subsidy, evened, tiles, works] = await homeCategories(
      'Subsidy',
      'Evened',
      'Tiles',
      'Works',
    );
    const capital = await createCategoryGroup(t.ctx, { name: 'Capital', type: 'capital' });
    const property = await createCategory(t.ctx, { groupId: capital.id, name: 'Property' });
    const renovation = await createTag(t.ctx, 'Renovation');
    const under = (categoryId?: string) => ({ tagIds: [renovation.id], categoryId });
    await seedEurRates(t.ctx, [['2024-12-03', '0.9400']]);
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-12-01', amountMinor: -4000, classify: under(subsidy) },
      { bookingDate: '2024-12-02', amountMinor: 9000, classify: under(subsidy) },
      { bookingDate: '2024-12-02', amountMinor: -700, classify: under(evened) },
      { bookingDate: '2024-12-02', amountMinor: 700, classify: under(evened) },
      { bookingDate: '2024-12-03', amountMinor: -20000, classify: under(works) },
      { bookingDate: '2024-12-04', amountMinor: 1000, classify: under(works) },
      { bookingDate: '2024-12-05', amountMinor: -900000, classify: under(property.id) },
      // The largest cost of all, last all the same.
      { bookingDate: '2024-12-06', amountMinor: -990000, classify: under() },
      { bookingDate: '2024-12-07', amountMinor: -5555, classify: { categoryId: tiles } },
    ]);
    await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-12-03', amountMinor: -10000, classify: under(tiles) },
    ]);

    expect(await rowsOf(renovation.id)).toEqual([
      ['Capital › Property', -900000],
      ['Home › Works', -19000],
      ['Home › Tiles', -9400],
      ['Home › Evened', 0],
      ['Home › Subsidy', 5000],
      ['Unclassified', -990000],
    ]);
    const { totalMinor } = await getTagReport(t.ctx, TODAY, 'all-time', renovation.id);
    expect(totalMinor).toBe(-1913400);
  });

  it('cover the Period only, with no row for Unclassified when there is none', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const [works, garden] = await homeCategories('Works', 'Garden');
    const renovation = await createTag(t.ctx, 'Renovation');
    const under = (categoryId?: string) => ({ tagIds: [renovation.id], categoryId });
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-12-31', amountMinor: -700, classify: under(works) },
      { bookingDate: '2024-12-31', amountMinor: -300, classify: under() },
      { bookingDate: '2025-01-01', amountMinor: -500, classify: under(garden) },
    ]);

    expect(await rowsOf(renovation.id, 'year-to-date')).toEqual([['Home › Garden', -500]]);
  });

  it('count a Split line under its own Category, only when it or its Transaction carries the Tag', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const [works, garden] = await homeCategories('Works', 'Garden');
    const renovation = await createTag(t.ctx, 'Renovation');
    const [invoice, stay] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-07-02', amountMinor: -40000 },
      { bookingDate: '2024-07-03', amountMinor: -900, classify: { tagIds: [renovation.id] } },
    ]);
    await splitTransaction(t.ctx, invoice!, [
      { amountMinor: -35000, categoryId: works, tagNames: ['Renovation'] },
      { amountMinor: -10000, categoryId: garden },
      { amountMinor: 5000, categoryId: works, tagNames: ['Renovation'] },
    ]);
    await splitTransaction(t.ctx, stay!, [
      { amountMinor: -600, categoryId: works, tagNames: ['Renovation'] },
      { amountMinor: -300, categoryId: garden },
    ]);

    expect(await rowsOf(renovation.id)).toEqual([
      ['Home › Works', -30600],
      ['Home › Garden', -300],
    ]);
  });

  it('are none for a Tag with nothing in the Period', async () => {
    const unused = await createTag(t.ctx, 'Unused');

    expect(await rowsOf(unused.id)).toEqual([]);
  });

  it('each open a Drill-down adding up to its row, Unclassified included', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const [works, garden] = await homeCategories('Works', 'Garden');
    const renovation = await createTag(t.ctx, 'Renovation');
    const under = (categoryId?: string) => ({ tagIds: [renovation.id], categoryId });
    const [invoice] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-07-02', amountMinor: -40000 },
      { bookingDate: '2024-07-03', amountMinor: 2500, classify: under(garden) },
      { bookingDate: '2024-07-04', amountMinor: -100, classify: under(works) },
      { bookingDate: '2024-07-05', amountMinor: -80, classify: under() },
    ]);
    await splitTransaction(t.ctx, invoice!, [
      { amountMinor: -30000, categoryId: works, tagNames: ['Renovation'] },
      { amountMinor: -10000, categoryId: works },
    ]);

    const { categories, queries } = await getTagReport(t.ctx, TODAY, 'all-time', renovation.id);
    const drills = [];
    for (const { categoryId, label } of categories) {
      const { value, transactions } = await listCellTransactions(t.ctx, queries.byCategory, {
        row: categoryId,
      });
      drills.push([label, value, transactions.map((transaction) => transaction.chfMinor)]);
    }

    expect(drills).toEqual([
      ['Home › Works', -30100, [-100, -30000]],
      ['Home › Garden', 2500, [2500]],
      ['Unclassified', -80, [-80]],
    ]);
  });
});
