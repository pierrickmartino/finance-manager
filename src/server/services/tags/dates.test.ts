import { describe, expect, it } from 'vitest';
import { setupTestDatabase } from '@test/support/db';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { createCategory, createCategoryGroup } from '../categories';
import { splitTransaction } from '../transactions';
import { createTag, getTagDates } from '.';

const t = setupTestDatabase();

describe('getTagDates', () => {
  it('gives the first and last booking dates of all time, across Currencies', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    const vacation = await createTag(t.ctx, 'Vacation 2025');
    const tagged = { tagIds: [vacation.id] };
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2025-06-01', amountMinor: -999 },
      { bookingDate: '2025-07-02', amountMinor: -40000, classify: tagged },
      { bookingDate: '2025-07-20', amountMinor: 5000, classify: tagged },
    ]);
    await seedClassified(t.ctx, ca, [
      { bookingDate: '2025-07-01', amountMinor: -6000, classify: tagged },
    ]);

    expect(await getTagDates(t.ctx, vacation.id)).toEqual({
      firstDate: '2025-07-01',
      lastDate: '2025-07-20',
    });
  });

  it('counts a Transaction with only a Split line carrying the Tag', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const home = await createCategoryGroup(t.ctx, { name: 'Home', type: 'expense' });
    const works = await createCategory(t.ctx, { groupId: home.id, name: 'Works' });
    const renovation = await createTag(t.ctx, 'Renovation');
    const [invoice] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2025-07-02', amountMinor: -40000 },
    ]);
    await splitTransaction(t.ctx, invoice!, [
      { amountMinor: -30000, categoryId: works.id, tagNames: ['Renovation'] },
      { amountMinor: -10000, categoryId: works.id },
    ]);

    expect(await getTagDates(t.ctx, renovation.id)).toEqual({
      firstDate: '2025-07-02',
      lastDate: '2025-07-02',
    });
  });

  it('is null for an unused Tag', async () => {
    const unused = await createTag(t.ctx, 'Unused');

    expect(await getTagDates(t.ctx, unused.id)).toBeNull();
  });
});
