import { describe, expect, it } from 'vitest';
import { seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { seedEurRates } from '@test/support/fx';
import { createCategory, createCategoryGroup } from '../categories';
import { splitTransaction } from '../transactions';
import { linkTransfer, splitLineSide, transactionSide } from '../transfers';
import type { PeriodPreset } from '@/lib/analytics/period';
import { createPayee, listPayeeTotals, type PayeeTotal } from '.';

const t = setupTestDatabase();

/**
 * The tests' today: Last 12 months, the page's default Period, is 21 Mar 2024 to 20 Mar 2025, Mar
 * 2024 to Mar 2025 by month.
 */
const TODAY = '2025-03-20';

async function totalOf(
  payeeId: string,
  preset: PeriodPreset = 'rolling-12-months',
): Promise<PayeeTotal> {
  const totals = await listPayeeTotals(t.ctx, TODAY, preset);
  const found = totals.find((total) => total.payeeId === payeeId);
  if (!found) throw new Error(`No Payee total for ${payeeId}`);
  return found;
}

/** An Expense Category, for Split lines (every line needs one). */
async function expenseCategory() {
  const group = await createCategoryGroup(t.ctx, { name: 'Shopping', type: 'expense' });
  return createCategory(t.ctx, { groupId: group.id, name: 'Other' });
}

describe('Payee totals', () => {
  it('nets a Payee over the default Period, Last 12 months, a refund reducing it', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const migros = await createPayee(t.ctx, 'Migros');
    await seedClassified(t.ctx, ubs, [
      // The household's first Transaction, before the Period: Last 12 months is read whole.
      { bookingDate: '2023-01-05', amountMinor: -100 },
      { bookingDate: '2024-06-10', amountMinor: -12000, classify: { payeeId: migros.id } },
      { bookingDate: '2024-06-20', amountMinor: 2000, classify: { payeeId: migros.id } },
      { bookingDate: '2025-03-02', amountMinor: -5000, classify: { payeeId: migros.id } },
    ]);

    const total = await totalOf(migros.id);

    expect(total.totalMinor).toBe(-15000);
    expect(total.transactionCount).toBe(3);
    expect(total.intervals.map((interval) => interval.key)).toEqual([
      ...['2024-03', '2024-04', '2024-05', '2024-06', '2024-07', '2024-08', '2024-09'],
      ...['2024-10', '2024-11', '2024-12', '2025-01', '2025-02', '2025-03'],
    ]);
    expect(total.intervals.find((interval) => interval.key === '2024-06')).toMatchObject({
      label: 'Jun 2024',
      valueMinor: -10000,
      isPartial: false,
      isToDate: false,
    });
    expect(total.intervals.find((interval) => interval.key === '2024-07')?.valueMinor).toBe(0);
  });

  it('ignores Transactions outside the Period, and flags its first and current Intervals', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const coop = await createPayee(t.ctx, 'Coop');
    await seedClassified(t.ctx, ubs, [
      // The day before the Period starts, and the day after today.
      { bookingDate: '2024-03-20', amountMinor: -70000, classify: { payeeId: coop.id } },
      { bookingDate: '2025-03-21', amountMinor: -80000, classify: { payeeId: coop.id } },
      // The Period's first and last days.
      { bookingDate: '2024-03-21', amountMinor: -1000, classify: { payeeId: coop.id } },
      { bookingDate: '2025-03-20', amountMinor: -2000, classify: { payeeId: coop.id } },
    ]);

    const { totalMinor, transactionCount, intervals } = await totalOf(coop.id);

    expect(totalMinor).toBe(-3000);
    expect(transactionCount).toBe(2);
    expect(intervals[0]).toEqual({
      key: '2024-03',
      label: 'Mar 2024',
      from: '2024-03-21',
      to: '2024-03-31',
      valueMinor: -1000,
      isPartial: true,
      isToDate: false,
    });
    expect(intervals.at(-1)).toEqual({
      key: '2025-03',
      label: 'Mar 2025',
      from: '2025-03-01',
      to: '2025-03-20',
      valueMinor: -2000,
      isPartial: true,
      isToDate: true,
    });
    expect(
      intervals.slice(1, -1).every((interval) => !interval.isPartial && !interval.isToDate),
    ).toBe(true);
  });

  it('converts a EUR Transaction to CHF at its booking date', async () => {
    const ca = await seedAccount(t.ctx, 'CA', 'EUR');
    const fnac = await createPayee(t.ctx, 'Fnac');
    await seedEurRates(t.ctx, [
      ['2024-09-09', '0.9000'],
      ['2024-09-10', '0.9400'],
      ['2024-09-11', '0.9800'],
    ]);
    await seedClassified(t.ctx, ca, [
      { bookingDate: '2024-09-10', amountMinor: -10000, classify: { payeeId: fnac.id } },
    ]);

    // EUR -100.00 at the 10 September rate, 0.94.
    expect((await totalOf(fnac.id)).totalMinor).toBe(-9400);
  });

  it("counts a Split line under its own Payee, or under its Transaction's", async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const manor = await createPayee(t.ctx, 'Manor');
    const cafe = await createPayee(t.ctx, 'Café');
    const shop = await expenseCategory();
    const [shopping] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-11-05', amountMinor: -10000, classify: { payeeId: manor.id } },
    ]);
    await splitTransaction(t.ctx, shopping!, [
      { amountMinor: -7000, categoryId: shop.id },
      { amountMinor: -3000, categoryId: shop.id, payeeId: cafe.id },
    ]);

    expect(await totalOf(manor.id)).toMatchObject({ totalMinor: -7000, transactionCount: 1 });
    expect(await totalOf(cafe.id)).toMatchObject({ totalMinor: -3000, transactionCount: 1 });
  });

  it('leaves out Transfers and Split lines that are Transfer sides', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const savings = await seedAccount(t.ctx, 'Savings');
    const bank = await createPayee(t.ctx, 'My bank');
    const shop = await expenseCategory();
    const [out, rentAndSaving] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-10-01', amountMinor: -50000, classify: { payeeId: bank.id } },
      { bookingDate: '2024-10-15', amountMinor: -150000, classify: { payeeId: bank.id } },
    ]);
    const [into, lineInto] = await seedClassified(t.ctx, savings, [
      { bookingDate: '2024-10-01', amountMinor: 50000, classify: { payeeId: bank.id } },
      { bookingDate: '2024-10-15', amountMinor: 100000 },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(out!), transactionSide(into!)] });
    const split = await splitTransaction(t.ctx, rentAndSaving!, [
      { amountMinor: -100000, categoryId: shop.id },
      { amountMinor: -50000, categoryId: shop.id },
    ]);
    await linkTransfer(t.ctx, {
      sides: [splitLineSide(split.splitLines[0]!.id), transactionSide(lineInto!)],
    });

    // Only the -500.00 line that is no Transfer side.
    expect(await totalOf(bank.id)).toMatchObject({ totalMinor: -50000, transactionCount: 1 });
  });

  it('counts Unclassified Transactions, one awaiting confirmation as a Transfer included', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const post = await seedAccount(t.ctx, 'Post');
    const twint = await createPayee(t.ctx, 'TWINT');
    // Opposite amounts on the same day between two own Accounts: a Transfer candidate.
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2025-01-10', amountMinor: -30000, classify: { payeeId: twint.id } },
      { bookingDate: '2025-02-10', amountMinor: -1500, classify: { payeeId: twint.id } },
    ]);
    await seedClassified(t.ctx, post, [{ bookingDate: '2025-01-10', amountMinor: 30000 }]);

    expect(await totalOf(twint.id)).toMatchObject({ totalMinor: -31500, transactionCount: 2 });
  });

  it('counts Capital', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const notary = await createPayee(t.ctx, 'Notary');
    const capital = await createCategoryGroup(t.ctx, { name: 'Capital', type: 'capital' });
    const property = await createCategory(t.ctx, { groupId: capital.id, name: 'Property' });
    await seedClassified(t.ctx, ubs, [
      {
        bookingDate: '2024-12-01',
        amountMinor: -5000000,
        classify: { payeeId: notary.id, categoryId: property.id },
      },
    ]);

    expect((await totalOf(notary.id)).totalMinor).toBe(-5000000);
  });

  it('returns a Payee with nothing in the Period with no total', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const old = await createPayee(t.ctx, 'Old shop');
    const unused = await createPayee(t.ctx, 'Unused');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2023-05-01', amountMinor: -4000, classify: { payeeId: old.id } },
    ]);

    for (const payee of [old, unused]) {
      const total = await totalOf(payee.id);
      expect(total.totalMinor).toBeNull();
      expect(total.transactionCount).toBe(0);
      expect(total.intervals).toHaveLength(13);
      expect(total.intervals.every((interval) => interval.valueMinor === 0)).toBe(true);
    }
  });

  it('nets only the days of a shorter Period, Year to date by month', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const migros = await createPayee(t.ctx, 'Migros');
    await seedClassified(t.ctx, ubs, [
      // The day before the year starts, then inside it.
      { bookingDate: '2024-12-31', amountMinor: -9000, classify: { payeeId: migros.id } },
      { bookingDate: '2025-01-01', amountMinor: -1000, classify: { payeeId: migros.id } },
      { bookingDate: '2025-03-20', amountMinor: -2000, classify: { payeeId: migros.id } },
    ]);

    const total = await totalOf(migros.id, 'year-to-date');

    expect(total.totalMinor).toBe(-3000);
    expect(total.transactionCount).toBe(2);
    expect(total.intervals.map((interval) => interval.key)).toEqual([
      '2025-01',
      '2025-02',
      '2025-03',
    ]);
    expect(total.intervals[0]).toMatchObject({ from: '2025-01-01', to: '2025-01-31' });
    expect(total.intervals[0]?.isPartial).toBe(false);
  });

  it('starts All time at the first Transaction, split by quarter, the first cut short', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const coop = await createPayee(t.ctx, 'Coop');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2023-05-10', amountMinor: -1000, classify: { payeeId: coop.id } },
      { bookingDate: '2024-02-15', amountMinor: -2000 },
      { bookingDate: '2025-03-20', amountMinor: -4000, classify: { payeeId: coop.id } },
    ]);

    const total = await totalOf(coop.id, 'all-time');

    expect(total.totalMinor).toBe(-5000);
    expect(total.intervals.map((interval) => interval.key)).toEqual([
      ...['2023-Q2', '2023-Q3', '2023-Q4', '2024-Q1'],
      ...['2024-Q2', '2024-Q3', '2024-Q4', '2025-Q1'],
    ]);
    expect(total.intervals[0]).toEqual({
      key: '2023-Q2',
      label: 'Q2 2023',
      from: '2023-05-10',
      to: '2023-06-30',
      valueMinor: -1000,
      isPartial: true,
      isToDate: false,
    });
    expect(total.intervals.at(-1)).toMatchObject({
      from: '2025-01-01',
      to: '2025-03-20',
      valueMinor: -4000,
      isPartial: true,
      isToDate: true,
    });
  });

  it('cuts a Period reaching before the first Transaction to it, a long one split by year', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const coop = await createPayee(t.ctx, 'Coop');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2021-04-02', amountMinor: -1000, classify: { payeeId: coop.id } },
    ]);

    // Since 2021 on 20 Mar 2025, reaching before the first Transaction, 2 Apr 2021.
    const total = await totalOf(coop.id, 'this-year-and-last-4');

    expect(total.totalMinor).toBe(-1000);
    expect(total.intervals.map((interval) => interval.key)).toEqual([
      '2021',
      '2022',
      '2023',
      '2024',
      '2025',
    ]);
    expect(total.intervals[0]).toMatchObject({
      from: '2021-04-02',
      to: '2021-12-31',
      valueMinor: -1000,
      isPartial: true,
      isToDate: false,
    });
  });

  it('returns a Payee with nothing in a shorter Period with no total, every Interval at 0', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const coop = await createPayee(t.ctx, 'Coop');
    await seedClassified(t.ctx, ubs, [
      { bookingDate: '2024-12-10', amountMinor: -4000, classify: { payeeId: coop.id } },
    ]);

    // Year to date on 20 Mar 2025: 1 Jan to 20 Mar.
    const total = await totalOf(coop.id, 'year-to-date');

    expect(total.totalMinor).toBeNull();
    expect(total.transactionCount).toBe(0);
    expect(total.intervals.map((interval) => interval.key)).toEqual([
      '2025-01',
      '2025-02',
      '2025-03',
    ]);
    expect(total.intervals.every((interval) => interval.valueMinor === 0)).toBe(true);
  });

  it('counts Split lines and leaves out Transfers over any Period', async () => {
    const ubs = await seedAccount(t.ctx, 'UBS');
    const savings = await seedAccount(t.ctx, 'Savings');
    const manor = await createPayee(t.ctx, 'Manor');
    const cafe = await createPayee(t.ctx, 'Café');
    const shop = await expenseCategory();
    const [shopping, out] = await seedClassified(t.ctx, ubs, [
      { bookingDate: '2025-02-05', amountMinor: -10000, classify: { payeeId: manor.id } },
      { bookingDate: '2025-02-06', amountMinor: -50000, classify: { payeeId: manor.id } },
    ]);
    const [into] = await seedClassified(t.ctx, savings, [
      { bookingDate: '2025-02-06', amountMinor: 50000 },
    ]);
    await linkTransfer(t.ctx, { sides: [transactionSide(out!), transactionSide(into!)] });
    await splitTransaction(t.ctx, shopping!, [
      { amountMinor: -7000, categoryId: shop.id },
      { amountMinor: -3000, categoryId: shop.id, payeeId: cafe.id },
    ]);

    expect(await totalOf(manor.id, 'year-to-date')).toMatchObject({
      totalMinor: -7000,
      transactionCount: 1,
    });
    expect(await totalOf(cafe.id, 'year-to-date')).toMatchObject({
      totalMinor: -3000,
      transactionCount: 1,
    });
  });
});
