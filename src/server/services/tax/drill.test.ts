import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createCategory, createCategoryGroup } from '../categories';
import { splitTransaction } from '../transactions';
import { createTaxGroup, markCategory, readTaxDrill, readTaxFile } from '.';

/** The amounts behind one total of the Tax file. Amounts are minor units. */

const t = setupTestDatabase();
const READ = { year: 2025, today: '2026-03-20' };

/**
 * A Tax group "Health" with Doctor (paid and refunded on two Accounts, and a Split line) and
 * Pharmacy, beside a Category with no Tax group.
 */
async function seedHealth() {
  const health = await createTaxGroup(t.ctx, { name: 'Health' });
  const group = await createCategoryGroup(t.ctx, { name: 'Costs', type: 'expense' });
  const create = (name: string) => createCategory(t.ctx, { groupId: group.id, name });
  const [doctor, pharmacy, food] = [
    await create('Doctor'),
    await create('Pharmacy'),
    await create('Food'),
  ];
  await markCategory(t.ctx, doctor.id, { taxGroupId: health.id });
  await markCategory(t.ctx, pharmacy.id, { taxGroupId: health.id });
  await seedEurRates(t.ctx, [['2025-04-01', '0.9000']]);

  const main = await seedAccount(t.ctx, 'Main');
  const euro = await seedAccount(t.ctx, 'Euro', 'EUR');
  const [paid, mixed, pills] = await seedClassified(t.ctx, main, [
    { bookingDate: '2025-02-01', amountMinor: -300_00, classify: { categoryId: doctor.id } },
    { bookingDate: '2025-03-01', amountMinor: -100_00, classify: { categoryId: food.id } },
    { bookingDate: '2025-05-01', amountMinor: -20_00, classify: { categoryId: pharmacy.id } },
    { bookingDate: '2024-12-31', amountMinor: -1_00, classify: { categoryId: doctor.id } },
  ]);
  const { splitLines } = await splitTransaction(t.ctx, mixed!, [
    { amountMinor: -60_00, categoryId: doctor.id },
    { amountMinor: -40_00, categoryId: food.id },
  ]);
  const [refund] = await seedClassified(t.ctx, euro, [
    { bookingDate: '2025-04-01', amountMinor: 50_00, classify: { categoryId: doctor.id } },
  ]);
  const lineOf = (amountMinor: number) =>
    splitLines.find((line) => line.amountMinor === amountMinor)!.id;
  return {
    taxGroupId: health.id,
    categories: { doctor: doctor.id, food: food.id },
    accounts: { main: main.id, euro: euro.id },
    transactions: { paid: paid!, mixed: mixed!, pills: pills!, refund: refund! },
    lines: { doctor: lineOf(-60_00), food: lineOf(-40_00) },
  };
}

describe('Opening a total', () => {
  it("lists a Tax group's Transactions and Split lines, newest first", async () => {
    const { taxGroupId, transactions, lines } = await seedHealth();

    const drill = await readTaxDrill(t.ctx, { ...READ, section: 'tax-group', id: taxGroupId });

    expect(drill).toMatchObject({
      year: 2025,
      name: 'Health',
      accountName: null,
      // -300 - 60 + 50 x 0.9 - 20
      chfMinor: -335_00,
      unconvertedCount: 0,
    });
    expect(drill.amounts).toMatchObject([
      { transactionId: transactions.pills, lineId: null, amountMinor: -20_00 },
      {
        transactionId: transactions.refund,
        lineId: null,
        amountMinor: 50_00,
        currency: 'EUR',
        chfMinor: 45_00,
        transaction: { id: transactions.refund, accountName: 'Euro' },
      },
      {
        transactionId: transactions.mixed,
        lineId: lines.doctor,
        amountMinor: -60_00,
        transaction: { id: transactions.mixed, amountMinor: -100_00 },
      },
      { transactionId: transactions.paid, lineId: null, amountMinor: -300_00 },
    ]);
  });

  it("lists a Category's, marked or not, and one Account's part of it", async () => {
    const { categories, accounts, transactions, lines } = await seedHealth();
    const open = (id: string, accountId?: string) =>
      readTaxDrill(t.ctx, { ...READ, section: 'category', id, accountId });

    expect(await open(categories.food)).toMatchObject({
      name: 'Food',
      chfMinor: -40_00,
      amounts: [{ transactionId: transactions.mixed, lineId: lines.food }],
    });
    expect(await open(categories.doctor, accounts.main)).toMatchObject({
      name: 'Doctor',
      accountName: 'Main',
      chfMinor: -360_00,
      amounts: [{ lineId: lines.doctor }, { transactionId: transactions.paid }],
    });
    expect((await open(categories.doctor, accounts.euro)).amounts).toMatchObject([
      { transactionId: transactions.refund },
    ]);
  });

  it('opens every total of the Tax file on the same figure', async () => {
    await seedHealth();
    const file = await readTaxFile(t.ctx, READ);
    const categories = [
      ...file.taxGroups.flatMap((group) => group.categories),
      ...file.ungroupedCategories,
    ];
    const targets = [
      ...file.taxGroups.map((total) => ({ section: 'tax-group' as const, total })),
      ...categories.flatMap((total) => [
        { section: 'category' as const, total },
        ...total.accounts.map((account) => ({
          section: 'category' as const,
          total: { ...account, id: total.id },
          accountId: account.id,
        })),
      ]),
    ];

    expect(targets).toHaveLength(8);
    for (const { total, ...target } of targets) {
      const { chfMinor, unconvertedCount } = total;
      expect(await readTaxDrill(t.ctx, { ...READ, ...target, id: total.id })).toMatchObject({
        chfMinor,
        unconvertedCount,
      });
    }
  });

  it('lists an amount with no FX rate and counts it as left out', async () => {
    const { categories } = await seedHealth();
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Early euro', 'EUR'), [
      { bookingDate: '2025-01-02', amountMinor: -9_00, classify: { categoryId: categories.food } },
    ]);

    const drill = await readTaxDrill(t.ctx, { ...READ, section: 'category', id: categories.food });

    expect(drill).toMatchObject({ chfMinor: -40_00, unconvertedCount: 1 });
    expect(drill.amounts.at(-1)).toMatchObject({ amountMinor: -9_00, chfMinor: null, rate: null });
  });

  it('is empty for a Tax group with nothing in the year', async () => {
    const { id } = await createTaxGroup(t.ctx, { name: 'Donations' });

    expect(await readTaxDrill(t.ctx, { ...READ, section: 'tax-group', id })).toMatchObject({
      name: 'Donations',
      chfMinor: 0,
      amounts: [],
    });
  });

  it('refuses a Tax group, a Category or an Account that does not exist', async () => {
    const { categories } = await seedHealth();
    const unknown = '00000000-0000-4000-8000-000000000000';

    for (const target of [
      { section: 'tax-group' as const, id: unknown },
      { section: 'category' as const, id: 'not-an-id' },
      { section: 'category' as const, id: categories.food, accountId: unknown },
    ]) {
      await expect(readTaxDrill(t.ctx, { ...READ, ...target })).rejects.toMatchObject({
        code: 'not_found',
      });
    }
  });
});
