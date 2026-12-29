import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, openDrill, originOf, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { dimensionOf } from '@/lib/financial-health/indicator';
import { openTestAccount } from '@test/support/tax';
import { presetPeriod } from '@/lib/analytics/period';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import type { CategoryChange } from '@/lib/financial-health/spending';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';
import { splitTransaction } from '../transactions';

/**
 * Financial health's Spending structure: how Expense moves, how concentrated it is and which
 * Categories moved it. Today is 20 May 2025: Last 90 days starts on 20 February, and its
 * Comparison period runs from 22 November 2024 to 19 February 2025.
 */

const t = setupTestDatabase();

const EXPENSES = ['rent', 'food', 'health', 'travel', 'clothes', 'gifts'] as const;
type CategoryName = (typeof EXPENSES)[number] | 'salary' | 'renovation';
type Row = readonly [bookingDate: string, category: CategoryName | null, amountMinor: number];

let account: Account;
let categoryIds: Record<CategoryName, string>;

beforeEach(async () => {
  fixToday('2025-05-20');
  account = await openTestAccount(t.ctx, 'UBS');
  const group = async (name: string, type: 'income' | 'expense' | 'capital') =>
    (await createCategoryGroup(t.ctx, { name, type })).id;
  const [living, pay, home] = [
    await group('Living', 'expense'),
    await group('Pay', 'income'),
    await group('Home', 'capital'),
  ];
  const add = async (groupId: string, name: string) =>
    (await createCategory(t.ctx, { groupId, name })).id;
  categoryIds = {
    rent: await add(living, 'Rent'),
    food: await add(living, 'Food'),
    health: await add(living, 'Health'),
    travel: await add(living, 'Travel'),
    clothes: await add(living, 'Clothes'),
    gifts: await add(living, 'Gifts'),
    salary: await add(pay, 'Salary'),
    renovation: await add(home, 'Renovation'),
  };
});

afterEach(() => {
  vi.useRealTimers();
});

const seed = (rows: readonly Row[], on: Account = account) =>
  seedClassified(
    t.ctx,
    on,
    rows.map(([bookingDate, category, amountMinor]) => ({
      bookingDate,
      amountMinor,
      ...(category && { classify: { categoryId: categoryIds[category] } }),
    })),
  );

const THEN = '2025-01-10';
const NOW = '2025-04-10';
/** Before the Comparison period, so the Transactions cover it. */
const EARLY: Row = ['2024-11-01', 'salary', 100_000];

const spendingOf = ({ dimensions }: FinancialHealth) =>
  dimensionOf({ dimensions }, 'spendingStructure');

describe('Expense growth', () => {
  it('is the change in Expense as a share of the Comparison period, and a key indicator', async () => {
    await seed([EARLY, [THEN, 'rent', -200_000], [NOW, 'rent', -250_000]]);

    const health = await readHealth(t.ctx);

    expect(spendingOf(health).keyIndicatorId).toBe('expenseGrowth');
    const growth = indicatorOf(health, 'expenseGrowth');
    expect(growth).toMatchObject({
      dimension: 'spendingStructure',
      label: 'Expense growth',
      value: { unit: 'percent', amount: 0.25 },
      earlier: { unit: 'chf', amount: 200_000 },
      // Its % is the value itself; more spending is never good.
      change: { unit: 'chf', amount: 50_000, percent: null, isGood: false },
      comparisonNote: null,
      reference: { kind: 'period', from: '2025-02-20', to: '2025-05-20' },
      // FH-005 fires on it, from 15%.
      assessment: 'toWatch',
      confidence: { level: 'complete' },
    });
    expect(growth.calculation.inputs.map(({ value }) => value)).toEqual([
      { unit: 'chf', amount: 250_000 },
      { unit: 'chf', amount: 200_000 },
    ]);
    // Both stretches, as booked.
    expect((await openDrill(t.ctx, growth.href)).sumChfMinor).toBe(-450_000);
    expect(originOf(growth.href!)).toEqual({
      kind: 'financialHealth',
      period: presetPeriod('rolling-90-days'),
    });
  });

  it('is unavailable, and says why, when the Transactions cover too little of the Comparison period', async () => {
    await seed([
      ['2025-01-20', 'rent', -200_000],
      [NOW, 'rent', -250_000],
    ]);

    const health = await readHealth(t.ctx);

    expect(indicatorOf(health, 'expenseGrowth')).toMatchObject({
      value: null,
      earlier: null,
      change: null,
      confidence: {
        level: 'unavailable',
        reasons: [{ text: 'Not compared: Transactions start 20 Jan 2025.' }],
      },
    });
    expect(spendingOf(health).categoryChanges).toEqual({
      label: null,
      note: 'Not compared: Transactions start 20 Jan 2025',
      confidence: { level: 'complete', reasons: [] },
      increases: [],
      decreases: [],
    });
    // What reads the Period alone still has a value, with no change.
    expect(indicatorOf(health, 'largestExpenseCategories')).toMatchObject({
      value: { unit: 'percent', amount: 1 },
      earlier: null,
      change: null,
      comparisonNote: 'Not compared: Transactions start 20 Jan 2025',
    });
  });

  it.each([
    ['zero', [], 'Expense was zero over the Comparison period.'],
    ['negative', [[THEN, 'rent', 5_000]], 'Expense was negative over the Comparison period.'],
    [
      'a tiny amount',
      [[THEN, 'rent', -100]],
      "Expense is too far from the Comparison period's for a % to say.",
    ],
  ] as [string, Row[], string][])(
    'is unavailable when Expense was %s before',
    async (_, then, text) => {
      await seed([EARLY, ...then, [NOW, 'rent', -250_000]]);

      expect(indicatorOf(await readHealth(t.ctx), 'expenseGrowth')).toMatchObject({
        value: null,
        // The CHF change stays when no % says anything.
        change: { unit: 'chf', direction: 'up' },
        confidence: { level: 'unavailable', reasons: [{ text }] },
      });
    },
  );

  it('is Partial for Unclassified money in the Comparison period alone', async () => {
    await seed([EARLY, [THEN, 'rent', -200_000], [THEN, null, -90_000], [NOW, 'rent', -250_000]]);

    const health = await readHealth(t.ctx);

    expect(indicatorOf(health, 'expenseGrowth').confidence.level).toBe('partial');
    expect(indicatorOf(health, 'largestExpenseCategories').confidence.level).toBe('complete');
  });
});

it('has no Expense growth when refunds exceed spending over the Period', async () => {
  await seed([EARLY, [THEN, 'rent', -200_000], [NOW, 'rent', 5_000]]);

  expect(indicatorOf(await readHealth(t.ctx), 'expenseGrowth')).toMatchObject({
    value: null,
    change: { amount: -205_000 },
    confidence: { reasons: [{ text: 'Expense is negative over this Period.' }] },
  });
});

describe('Average monthly Expense', () => {
  it('is over the complete calendar months only, net of refunds', async () => {
    await seed([
      ['2025-01-15', 'rent', -900_000],
      ['2025-02-05', 'rent', -100_000],
      ['2025-03-05', 'rent', -70_000],
      ['2025-03-25', 'food', 10_000],
      ['2025-04-05', 'renovation', -400_000],
      ['2025-04-05', 'rent', -80_000],
      ['2025-05-05', 'rent', -900_000],
    ]);

    const average = indicatorOf(await readHealth(t.ctx, 'all-time'), 'averageMonthlyExpense');

    expect(average).toMatchObject({
      label: 'Average monthly Expense',
      value: { unit: 'chf', amount: 80_000 },
      reference: { label: 'Over 3 complete months', from: '2025-02-01', to: '2025-04-30' },
      confidence: { level: 'complete' },
    });
    expect((await openDrill(t.ctx, average.href)).sumChfMinor).toBe(-240_000);
  });

  it('is unavailable under 3 complete months', async () => {
    await seed([
      ['2025-03-01', 'rent', -70_000],
      ['2025-04-05', 'rent', -80_000],
    ]);

    expect(indicatorOf(await readHealth(t.ctx, 'all-time'), 'averageMonthlyExpense')).toMatchObject(
      {
        value: null,
        confidence: {
          level: 'unavailable',
          reasons: [{ text: 'It needs at least 3 complete months in the Period: there are 2.' }],
        },
      },
    );
  });
});

describe("The five largest Categories' share of Expense", () => {
  const inputsOf = (health: FinancialHealth) =>
    indicatorOf(health, 'largestExpenseCategories').calculation.inputs.map(
      ({ label, value }) => [label, value && 'amount' in value ? value.amount : null] as const,
    );

  it('adds up the five largest, and compares with the five largest then', async () => {
    await seed([
      EARLY,
      [THEN, 'food', -60_000],
      [THEN, 'rent', -40_000],
      [NOW, 'rent', -50_000],
      [NOW, 'food', -20_000],
      [NOW, 'travel', -10_000],
      [NOW, 'clothes', -9_000],
      [NOW, 'gifts', -6_000],
      [NOW, 'health', -5_000],
      // Neither is Expense.
      [NOW, 'renovation', -700_000],
    ]);

    const health = await readHealth(t.ctx);
    const share = indicatorOf(health, 'largestExpenseCategories');

    expect(share).toMatchObject({
      label: 'Five largest Categories, of Expense',
      value: { unit: 'percent', amount: 0.95 },
      earlier: { unit: 'percent', amount: 1 },
      change: { unit: 'percentagePoints', direction: 'down', isGood: null },
    });
    expect((share.change as { amount: number }).amount).toBeCloseTo(-0.05, 10);
    expect(inputsOf(health)).toEqual([
      ['Living › Rent', 50_000],
      ['Living › Food', 20_000],
      ['Living › Travel', 10_000],
      ['Living › Clothes', 9_000],
      ['Living › Gifts', 6_000],
      ['Expense', 100_000],
    ]);
    const [rent] = share.calculation.inputs;
    expect((await openDrill(t.ctx, rent!.href)).sumChfMinor).toBe(-50_000);
  });

  it('is told apart from Spent, leaving Unclassified money out', async () => {
    await seed([
      [NOW, 'rent', -50_000],
      [NOW, null, -50_000],
    ]);

    const share = indicatorOf(await readHealth(t.ctx), 'largestExpenseCategories');

    expect(share.value).toEqual({ unit: 'percent', amount: 1 });
    expect(share.calculation.limits).toContain(
      'It is of Expense, not of Spent: Spending by Category on Analytics counts Unclassified money out too.',
    );
  });

  it('leaves out a Category refunded more than it spent, which still lowers Expense', async () => {
    await seed([
      [NOW, 'rent', -80_000],
      [NOW, 'food', -40_000],
      [NOW, 'health', -10_000],
      [NOW, 'health', 30_000],
    ]);

    const health = await readHealth(t.ctx);

    // 1,200 of the two over an Expense of 1,000.
    expect(indicatorOf(health, 'largestExpenseCategories').value).toEqual({
      unit: 'percent',
      amount: 1.2,
    });
    expect(inputsOf(health)).toEqual([
      ['Living › Rent', 80_000],
      ['Living › Food', 40_000],
      ['Expense', 100_000],
    ]);
  });

  it('counts each Split line under its own Category', async () => {
    const [id] = await seed([[NOW, 'rent', -100_000]]);
    await splitTransaction(t.ctx, id!, [
      { amountMinor: -60_000, categoryId: categoryIds.food },
      { amountMinor: -15_000, categoryId: categoryIds.gifts },
      { amountMinor: -25_000, categoryId: categoryIds.renovation },
    ]);

    expect(inputsOf(await readHealth(t.ctx))).toEqual([
      ['Living › Food', 60_000],
      ['Living › Gifts', 15_000],
      ['Expense', 75_000],
    ]);
  });

  it.each([
    ['zero', [[NOW, 'salary', 100_000]]],
    ['negative', [[NOW, 'food', 5_000]]],
  ] as [string, Row[]][])('is unavailable when Expense is %s', async (word, rows) => {
    await seed(rows);

    expect(indicatorOf(await readHealth(t.ctx), 'largestExpenseCategories')).toMatchObject({
      value: null,
      confidence: {
        level: 'unavailable',
        reasons: [{ text: `Expense is ${word} over this Period.` }],
      },
    });
  });
});

describe('Category increases and decreases', () => {
  const summary = (changes: readonly CategoryChange[]) =>
    changes.map(({ label, earlier, now, amount, percent }) => ({
      label,
      earlier,
      now,
      amount,
      percent,
    }));

  it('ranks what rose and what fell, with nothing then or nothing now included', async () => {
    const [split] = await seed([
      [NOW, 'food', -40_000],
      EARLY,
      [THEN, 'rent', -100_000],
      [NOW, 'rent', -125_000],
      [THEN, 'food', -10_000],
      [THEN, 'travel', -30_000],
      [THEN, 'clothes', -20_000],
      [NOW, 'clothes', -15_000],
      // Refunded more than it spent now.
      [THEN, 'health', -10_000],
      [NOW, 'health', 5_000],
    ]);
    // Of 400.00, 100.00 goes to Gifts, which had nothing then.
    await splitTransaction(t.ctx, split!, [
      { amountMinor: -30_000, categoryId: categoryIds.food },
      { amountMinor: -10_000, categoryId: categoryIds.gifts },
    ]);

    const health = await readHealth(t.ctx);
    const { label, note, increases, decreases } = spendingOf(health).categoryChanges!;

    expect({ label, note }).toEqual({ label: 'vs 22 Nov 2024 – 19 Feb', note: null });
    expect(summary(increases)).toEqual([
      { label: 'Living › Rent', earlier: 100_000, now: 125_000, amount: 25_000, percent: 0.25 },
      { label: 'Living › Food', earlier: 10_000, now: 30_000, amount: 20_000, percent: 2 },
      { label: 'Living › Gifts', earlier: 0, now: 10_000, amount: 10_000, percent: null },
    ]);
    expect(summary(decreases)).toEqual([
      { label: 'Living › Travel', earlier: 30_000, now: 0, amount: -30_000, percent: -1 },
      { label: 'Living › Health', earlier: 10_000, now: -5_000, amount: -15_000, percent: null },
      { label: 'Living › Clothes', earlier: 20_000, now: 15_000, amount: -5_000, percent: -0.25 },
    ]);
    // A change opens the Category's Transactions of both stretches.
    expect((await openDrill(t.ctx, decreases[0]!.href)).sumChfMinor).toBe(-30_000);
    expect((await openDrill(t.ctx, increases[0]!.href)).sumChfMinor).toBe(-225_000);
    expect(originOf(increases[0]!.href)).toMatchObject({ kind: 'financialHealth' });
  });

  it('keeps the five largest each way, and leaves out what has not moved', async () => {
    await seed([EARLY, ...EXPENSES.map((name, index): Row => [NOW, name, -1_000 * (index + 1)])]);

    const { increases, decreases } = spendingOf(await readHealth(t.ctx)).categoryChanges!;

    expect(increases.map(({ amount }) => amount)).toEqual([6_000, 5_000, 4_000, 3_000, 2_000]);
    expect(decreases).toEqual([]);
  });

  it('is not compared when no Expense of a stretch has an FX rate: unknown is not zero', async () => {
    const foreign = await openTestAccount(t.ctx, 'Foreign', { currency: 'USD' });
    await seed([EARLY, [NOW, 'rent', -100_000]]);
    await seed([[THEN, 'rent', -90_000]], foreign);

    const health = await readHealth(t.ctx);

    expect(spendingOf(health).categoryChanges).toMatchObject({
      note: 'Not compared: no FX rate',
      increases: [],
      decreases: [],
    });
    expect(indicatorOf(health, 'expenseGrowth')).toMatchObject({
      value: null,
      earlier: null,
      change: null,
      comparisonNote: 'Not compared: no FX rate',
    });
  });
});
