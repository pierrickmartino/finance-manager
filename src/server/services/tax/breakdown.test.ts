import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { createCategory, createCategoryGroup, type CategoryGroupType } from '../categories';
import { splitTransaction } from '../transactions';
import { linkTransfer, transactionSide } from '../transfers';
import { createTaxGroup, markCategory, readTaxFile, type TaxTotal } from '.';

/** A Tax group broken down, and the Categories left without one. Amounts are CHF minor units. */

const t = setupTestDatabase();

const read = () => readTaxFile(t.ctx, { year: 2025, today: '2026-03-20' });

/** A new Category of `type`, marked with `taxGroupId` when given. */
async function category(name: string, type: CategoryGroupType, taxGroupId?: string) {
  const group = await createCategoryGroup(t.ctx, { name: `${name} group`, type });
  const { id } = await createCategory(t.ctx, { groupId: group.id, name });
  if (taxGroupId) await markCategory(t.ctx, id, { taxGroupId });
  return id;
}

const named = <T extends { name: string } & TaxTotal>(totals: readonly T[]) =>
  totals.map(({ name, chfMinor }) => [name, chfMinor]);

describe('A Tax group broken down', () => {
  it('unfolds by Category, then by Account, each level adding up to the one above', async () => {
    const interest = await createTaxGroup(t.ctx, { name: 'Interest' });
    const bonds = await category('Bonds', 'income', interest.id);
    const savings = await category('Savings interest', 'income', interest.id);
    await category('Dividends', 'income', interest.id);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-12-31', amountMinor: 12_00, classify: { categoryId: savings } },
      { bookingDate: '2025-06-30', amountMinor: 8_00, classify: { categoryId: savings } },
      { bookingDate: '2025-06-30', amountMinor: 50_00, classify: { categoryId: bonds } },
    ]);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Nest egg'), [
      { bookingDate: '2025-12-31', amountMinor: 30_00, classify: { categoryId: savings } },
    ]);

    const [group] = (await read()).taxGroups;

    // 12 + 8 + 30 + 50; Dividends, with nothing in the year, is not listed
    expect(group!.chfMinor).toBe(100_00);
    expect(named(group!.categories)).toEqual([
      ['Bonds', 50_00],
      ['Savings interest', 50_00],
    ]);
    expect(named(group!.categories[0]!.accounts)).toEqual([['Main', 50_00]]);
    expect(named(group!.categories[1]!.accounts)).toEqual([
      ['Main', 20_00],
      ['Nest egg', 30_00],
    ]);
  });

  it('nets a refund on its own Account, and counts a Split line under its own Category', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const doctor = await category('Doctor', 'expense', health.id);
    const pharmacy = await category('Pharmacy', 'expense', health.id);
    const food = await category('Food', 'expense');
    const [, mixed] = await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-02-01', amountMinor: -300_00, classify: { categoryId: doctor } },
      { bookingDate: '2025-02-02', amountMinor: -100_00, classify: { categoryId: food } },
    ]);
    await splitTransaction(t.ctx, mixed!, [
      { amountMinor: -60_00, categoryId: pharmacy },
      { amountMinor: -40_00, categoryId: food },
    ]);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Refunds'), [
      { bookingDate: '2025-03-01', amountMinor: 120_00, classify: { categoryId: doctor } },
    ]);

    const file = await read();
    const [group] = file.taxGroups;

    expect(group!.chfMinor).toBe(-240_00);
    expect(named(group!.categories)).toEqual([
      ['Doctor', -180_00],
      ['Pharmacy', -60_00],
    ]);
    expect(named(group!.categories[0]!.accounts)).toEqual([
      ['Main', -300_00],
      ['Refunds', 120_00],
    ]);
    expect(named(file.ungroupedCategories)).toEqual([['Food', -40_00]]);
  });

  it('says at each level how many amounts it leaves out for want of an FX rate', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const doctor = await category('Doctor', 'expense', health.id);
    const classify = { categoryId: doctor };
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Euro', 'EUR'), [
      { bookingDate: '2025-02-03', amountMinor: -100_00, classify },
    ]);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-02-03', amountMinor: -5_00, classify },
    ]);

    const [group] = (await read()).taxGroups;

    expect(group!.categories).toMatchObject([
      {
        chfMinor: -5_00,
        unconvertedCount: 1,
        accounts: [
          { name: 'Euro', chfMinor: 0, unconvertedCount: 1 },
          { name: 'Main', chfMinor: -5_00, unconvertedCount: 0 },
        ],
      },
    ]);
  });
});

describe('Categories with no Tax group', () => {
  it('lists those with amounts in the year, broken down by Account', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const doctor = await category('Doctor', 'expense', health.id);
    const gifts = await category('Gifts', 'expense');
    const aside = await category('Aside', 'capital');
    const old = await category('Old', 'expense');
    await category('Unused', 'expense');
    const [, out] = await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-02-01', amountMinor: -300_00, classify: { categoryId: doctor } },
      { bookingDate: '2025-02-02', amountMinor: -50_00, classify: { categoryId: aside } },
      { bookingDate: '2025-02-03', amountMinor: -25_00, classify: { categoryId: gifts } },
      { bookingDate: '2024-12-31', amountMinor: -9_00, classify: { categoryId: old } },
      { bookingDate: '2025-02-04', amountMinor: -7_00 },
    ]);
    const [back] = await seedClassified(t.ctx, await seedAccount(t.ctx, 'Other'), [
      { bookingDate: '2025-02-02', amountMinor: 50_00 },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(out!), transactionSide(back!)] });

    // Not Doctor (marked), Aside (a Transfer side only), Old (another year) nor Unused
    expect((await read()).ungroupedCategories).toMatchObject([
      {
        id: gifts,
        name: 'Gifts',
        groupName: 'Gifts group',
        chfMinor: -25_00,
        accounts: [{ name: 'Main', chfMinor: -25_00 }],
      },
    ]);
  });
});
