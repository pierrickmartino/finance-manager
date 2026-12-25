import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createCategory, createCategoryGroup, type CategoryGroupType } from '../categories';
import { splitTransaction } from '../transactions';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import { createTaxGroup, listTaxYears, markCategory, readTaxFile, type TaxGroupTotal } from '.';

/** The Tax file, read whole for one Tax year (spec #541). Amounts are CHF minor units. */

const t = setupTestDatabase();
const TODAY = '2026-03-20';

const read = (year = 2025) => readTaxFile(t.ctx, { year, today: TODAY });

/** A new Category of `type`, marked with `taxGroupId` when given. */
async function category(name: string, type: CategoryGroupType, taxGroupId?: string) {
  const group = await createCategoryGroup(t.ctx, { name: `${name} group`, type });
  const { id } = await createCategory(t.ctx, { groupId: group.id, name });
  if (taxGroupId) await markCategory(t.ctx, id, { taxGroupId });
  return id;
}

async function total(name: string, year = 2025): Promise<TaxGroupTotal | undefined> {
  return (await read(year)).taxGroups.find((group) => group.name === name);
}

describe('The Tax year', () => {
  it('names the year read and its days', async () => {
    expect(await read()).toMatchObject({
      year: 2025,
      from: '2025-01-01',
      to: '2025-12-31',
      isToDate: false,
    });
  });

  it('refuses a year that has not begun', async () => {
    await expect(read(2027)).rejects.toMatchObject({ code: 'validation' });
  });

  it('counts by booking date from 1 January to 31 December, both included', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const doctor = await category('Doctor', 'expense', health.id);
    const classify = { categoryId: doctor };
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2024-12-31', amountMinor: -1_00, classify },
      { bookingDate: '2025-01-01', amountMinor: -10_00, classify },
      { bookingDate: '2025-12-31', amountMinor: -20_00, classify },
      { bookingDate: '2026-01-01', amountMinor: -400_00, classify },
    ]);

    // -10.00 - 20.00
    expect(await total('Health')).toMatchObject({ chfMinor: -30_00 });
    // The mark serves the year before too
    expect(await total('Health', 2024)).toMatchObject({ chfMinor: -1_00 });
  });

  it('counts nothing after today in the current year', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const classify = { categoryId: await category('Doctor', 'expense', health.id) };
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2026-01-01', amountMinor: -10_00, classify },
      { bookingDate: TODAY, amountMinor: -20_00, classify },
      { bookingDate: '2026-03-21', amountMinor: -400_00, classify },
    ]);

    expect(await read(2026)).toMatchObject({ from: '2026-01-01', to: TODAY, isToDate: true });
    // -10.00 - 20.00
    expect(await total('Health', 2026)).toMatchObject({ chfMinor: -30_00 });
  });
});

describe('The Tax years offered', () => {
  it('run from the first Transaction of any Account to the current year', async () => {
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-05-01', amountMinor: -1_00 },
    ]);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Old'), [
      { bookingDate: '2023-12-31', amountMinor: -1_00 },
      { bookingDate: '2024-01-01', amountMinor: -1_00 },
    ]);

    expect(await listTaxYears(t.ctx, { today: TODAY })).toEqual([2026, 2025, 2024, 2023]);
  });

  it('hold the current and the last complete year before any Transaction', async () => {
    expect(await listTaxYears(t.ctx, { today: TODAY })).toEqual([2026, 2025]);
  });
});

describe('Tax group totals', () => {
  it('lists a Tax group with nothing in the year at zero', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });

    expect((await read()).taxGroups).toEqual([
      {
        id: health.id,
        name: 'Health',
        chfMinor: 0,
        unconvertedCount: 0,
        categories: [],
        mortgageInterestLeftOut: null,
      },
    ]);
  });

  it('nets a refund against what was paid, over all the Categories marked', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const doctor = await category('Doctor', 'expense', health.id);
    const dentist = await category('Dentist', 'expense', health.id);
    const food = await category('Food', 'expense');
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-02-01', amountMinor: -300_00, classify: { categoryId: doctor } },
      { bookingDate: '2025-03-01', amountMinor: 120_50, classify: { categoryId: doctor } },
      { bookingDate: '2025-04-01', amountMinor: -80_00, classify: { categoryId: dentist } },
      { bookingDate: '2025-04-02', amountMinor: -55_00, classify: { categoryId: food } },
      { bookingDate: '2025-04-03', amountMinor: -7_00 },
    ]);

    // -300.00 + 120.50 - 80.00; Food carries no Tax group, the last one no Category
    expect(await total('Health')).toMatchObject({ chfMinor: -259_50 });
  });

  it('gathers Categories of any type', async () => {
    const mixed = await createTaxGroup(t.ctx, { name: 'Mixed' });
    const dividends = await category('Dividends', 'income', mixed.id);
    const fees = await category('Fees', 'expense', mixed.id);
    const buyIn = await category('Buy-in', 'capital', mixed.id);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-05-01', amountMinor: 900_00, classify: { categoryId: dividends } },
      { bookingDate: '2025-05-02', amountMinor: -40_00, classify: { categoryId: fees } },
      { bookingDate: '2025-05-03', amountMinor: -5_000_00, classify: { categoryId: buyIn } },
    ]);

    // 900 - 40 - 5000
    expect(await total('Mixed')).toMatchObject({ chfMinor: -4_140_00 });
  });

  it('counts each Split line under its own Category', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const gifts = await createTaxGroup(t.ctx, { name: 'Donations' });
    const doctor = await category('Doctor', 'expense', health.id);
    const charity = await category('Charity', 'expense', gifts.id);
    const food = await category('Food', 'expense');
    const [id] = await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-06-01', amountMinor: -100_00, classify: { categoryId: food } },
    ]);
    await splitTransaction(t.ctx, id!, [
      { amountMinor: -60_00, categoryId: doctor },
      { amountMinor: -30_00, categoryId: charity },
      { amountMinor: -10_00, categoryId: food },
    ]);

    expect(await total('Health')).toMatchObject({ chfMinor: -60_00 });
    expect(await total('Donations')).toMatchObject({ chfMinor: -30_00 });
  });

  it('never counts a Transfer side, whole or a Split line', async () => {
    const savings = await createTaxGroup(t.ctx, { name: 'Savings' });
    const aside = await category('Aside', 'capital', savings.id);
    const classify = { categoryId: aside };
    const [out, combined] = await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-07-01', amountMinor: -500_00, classify },
      { bookingDate: '2025-07-02', amountMinor: -70_00, classify },
    ]);
    const [back, half] = await seedClassified(t.ctx, await seedAccount(t.ctx, 'Other'), [
      { bookingDate: '2025-07-01', amountMinor: 500_00, classify },
      { bookingDate: '2025-07-02', amountMinor: 50_00, classify },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(out!), transactionSide(back!)] });
    const split = await splitTransaction(t.ctx, combined!, [
      { amountMinor: -50_00, categoryId: aside },
      { amountMinor: -20_00, categoryId: aside },
    ]);
    await linkTransfer(t.ctx, {
      sides: [splitLineSide(split.splitLines[0]!.id), transactionSide(half!)],
    });

    // Only the line that is no Transfer side: -20.00
    expect(await total('Savings')).toMatchObject({ chfMinor: -20_00 });
  });
});

describe('Conversion to CHF', () => {
  it('rounds each amount to the centime at its own date, then sums', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const doctor = await category('Doctor', 'expense', health.id);
    const classify = { categoryId: doctor };
    await seedEurRates(t.ctx, [
      ['2025-02-03', '0.9500'],
      ['2025-08-04', '0.9000'],
    ]);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Euro', 'EUR'), [
      { bookingDate: '2025-02-03', amountMinor: -11, classify },
      { bookingDate: '2025-02-03', amountMinor: -11, classify },
      { bookingDate: '2025-08-04', amountMinor: -100_00, classify },
    ]);

    // 0.11 x 0.95 = 0.1045, so 0.10 twice (0.21 if summed first); 100.00 x 0.90 = 90.00
    expect(await total('Health')).toMatchObject({ chfMinor: -90_20, unconvertedCount: 0 });
  });

  it('rounds each Split line on its own', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const doctor = await category('Doctor', 'expense', health.id);
    await seedEurRates(t.ctx, [['2025-02-03', '0.9500']]);
    const [id] = await seedClassified(t.ctx, await seedAccount(t.ctx, 'Euro', 'EUR'), [
      { bookingDate: '2025-02-03', amountMinor: -22, classify: { categoryId: doctor } },
    ]);
    await splitTransaction(t.ctx, id!, [
      { amountMinor: -11, categoryId: doctor },
      { amountMinor: -11, categoryId: doctor },
    ]);

    // 0.10 twice; the whole Transaction would give 0.21
    expect(await total('Health')).toMatchObject({ chfMinor: -20 });
  });

  it('leaves out an amount with no FX rate yet, and says how many', async () => {
    const health = await createTaxGroup(t.ctx, { name: 'Health' });
    const doctor = await category('Doctor', 'expense', health.id);
    const classify = { categoryId: doctor };
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-02-03', amountMinor: -5_00, classify },
    ]);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Euro', 'EUR'), [
      { bookingDate: '2025-02-03', amountMinor: -100_00, classify },
    ]);

    expect(await total('Health')).toMatchObject({ chfMinor: -5_00, unconvertedCount: 1 });
  });

  it("names the Currencies of the year converted at the app's FX rates", async () => {
    const food = await category('Food', 'expense');
    const classify = { categoryId: food };
    await seedEurRates(t.ctx, [['2024-02-05', '0.9500']]);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Main'), [
      { bookingDate: '2025-02-03', amountMinor: -5_00, classify },
    ]);
    await seedClassified(t.ctx, await seedAccount(t.ctx, 'Euro', 'EUR'), [
      { bookingDate: '2024-02-05', amountMinor: -100_00, classify },
    ]);

    expect((await read(2023)).rates).toEqual({ fxRateCurrencies: [] });
    expect((await read(2024)).rates).toEqual({ fxRateCurrencies: ['EUR'] });
    // Nothing moved in euros in 2025, but the balance still owed is converted
    expect((await read(2025)).rates).toEqual({ fxRateCurrencies: ['EUR'] });
  });
});
