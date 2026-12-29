import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fixToday,
  loadSection,
  openDrill,
  originOf,
  seedClassified,
} from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { dimensionOf } from '@/lib/financial-health/indicator';
import { seedLifePolicy } from '@test/support/pension';
import { openTestAccount } from '@test/support/tax';
import { seedTransactions } from '@test/support/transactions';
import { PERIOD_PRESETS, presetPeriod } from '@/lib/analytics/period';
import type { FinancialIndicator } from '@/lib/financial-health/indicator';
import type { Account } from '../accounts';
import { createCategory, createCategoryGroup } from '../categories';

/** Financial health's Liquidity and resilience (GLOSSARY). Today is 20 May 2025. */

const t = setupTestDatabase();

beforeEach(() => fixToday('2025-05-20'));
afterEach(() => {
  vi.useRealTimers();
});

/** What we hold: 9'000.00 in Liquid assets, a credit card owing 1'000.00 taken off. */
async function seedHoldings(): Promise<void> {
  const current = await openTestAccount(t.ctx, 'Household', { openingBalanceMinor: 600_000 });
  await openTestAccount(t.ctx, 'Savings', { kind: 'savings', openingBalanceMinor: 200_000 });
  await openTestAccount(t.ctx, 'Card', { kind: 'credit_card', openingBalanceMinor: -100_000 });
  await openTestAccount(t.ctx, 'Pillar', { kind: '3a', openingBalanceMinor: 5_000_000 });
  await openTestAccount(t.ctx, 'Loan', { kind: 'loan', openingBalanceMinor: -7_000_000 });
  await seedLifePolicy(t.ctx, 'Free', false, [['2025-01-01', 200_000]]);
  await seedLifePolicy(t.ctx, 'Tied', true, [['2025-01-01', 900_000]]);
  await seedTransactions(t.ctx.db, current, [{ bookingDate: '2024-01-01', amountMinor: 0 }]);
}

describe('Liquid assets', () => {
  it("are today's on Analytics' Account balances, a credit card and a free Life policy counted", async () => {
    await seedHoldings();

    const liquidAssets = indicatorOf(await readHealth(t.ctx), 'liquidAssets');
    const card = await loadSection(t.ctx, presetPeriod('rolling-90-days'), 'accountBalances');

    expect(liquidAssets).toMatchObject({
      dimension: 'liquidity',
      label: 'Liquid assets',
      value: { unit: 'chf', amount: 900_000 },
      reference: { kind: 'date', date: '2025-05-20' },
      change: null,
      confidence: { level: 'complete', reasons: [] },
    });
    expect(card.liquidAssets.total).toBe(900_000);
  });
});

/** The middle of each month from the one given to April 2025, the last complete one. */
function monthsFrom(first: string): string[] {
  const months: string[] = [];
  for (const day = new Date(`${first}-15T00:00:00Z`); day < new Date('2025-05-01');) {
    months.push(day.toISOString().slice(0, 10));
    day.setUTCMonth(day.getUTCMonth() + 1);
  }
  return months;
}

/**
 * An Account holding `heldMinor` today, 9'000.00 unless said, whose Transactions start on
 * `firstDay`, with these Expenses since.
 */
async function seedExpenses(
  firstDay: string,
  expenses: readonly (readonly [bookingDate: string, amountMinor: number])[],
  heldMinor = 900_000,
): Promise<Account> {
  const booked = expenses.reduce((sum, [, amountMinor]) => sum + amountMinor, 0);
  const account = await openTestAccount(t.ctx, 'Household', {
    openingBalanceMinor: heldMinor - booked,
  });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const { id: categoryId } = await createCategory(t.ctx, { groupId: living.id, name: 'Food' });
  await seedClassified(t.ctx, account, [
    { bookingDate: firstDay, amountMinor: 0 },
    ...expenses.map(([bookingDate, amountMinor]) => ({
      bookingDate,
      amountMinor,
      classify: { categoryId },
    })),
  ]);
  return account;
}

/** 500.00 of Expense in each month. */
const monthly = (first: string) => monthsFrom(first).map((day) => [day, -50_000] as const);

const coverageOf = async (preset?: Parameters<typeof readHealth>[1]) =>
  indicatorOf(await readHealth(t.ctx, preset), 'liquidAssetCoverage');

describe('Liquid asset coverage', () => {
  it('divides Liquid assets by the average monthly Expense of the last 12 complete months', async () => {
    // Neither the month before them nor the one still running counts.
    await seedExpenses('2024-01-01', [
      ['2024-04-30', -700_000],
      ...monthly('2024-05'),
      ['2025-05-02', -300_000],
    ]);

    const coverage = await coverageOf();

    expect(coverage).toMatchObject({
      label: 'Liquid asset coverage',
      value: { unit: 'months', amount: 18 },
      reference: {
        kind: 'stretch',
        label: 'Last 12 complete months',
        from: '2024-05-01',
        to: '2025-04-30',
      },
      confidence: { level: 'complete', reasons: [] },
    });
    expect(coverage.calculation.inputs).toMatchObject([
      { label: 'Liquid assets', value: { unit: 'chf', amount: 900_000 } },
      { label: 'Expense over these months', value: { unit: 'chf', amount: 600_000 } },
      { label: 'Average monthly Expense', value: { unit: 'chf', amount: 50_000 } },
    ]);
  });

  it('counts a month with no Expense in the average', async () => {
    await seedExpenses('2024-01-01', [['2024-08-15', -600_000]]);

    expect((await coverageOf()).value).toEqual({ unit: 'months', amount: 18 });
  });

  it('opens the Expense it reads, leading back to the page over its Period', async () => {
    await seedExpenses('2024-01-01', monthly('2024-05'));

    const { inputs } = (await coverageOf()).calculation;
    const href = inputs.find(({ label }) => label === 'Expense over these months')!.href!;

    expect(await openDrill(t.ctx, href)).toMatchObject({ total: 12 });
    expect(originOf(href)).toMatchObject({
      kind: 'financialHealth',
      period: { preset: 'rolling-90-days' },
    });
  });

  it('is the same whatever the Period', async () => {
    await seedExpenses('2024-01-01', monthly('2024-05'));

    const coverages: Pick<FinancialIndicator, 'value' | 'reference'>[] = [];
    for (const preset of PERIOD_PRESETS) {
      const { value, reference } = await coverageOf(preset);
      coverages.push({ value, reference });
    }

    expect(coverages.length).toBeGreaterThan(1);
    expect(coverages).toEqual(coverages.map(() => coverages[0]));
    expect(coverages[0]!.value).toEqual({ unit: 'months', amount: 18 });
  });

  it.each([
    { count: 11, firstDay: '2024-05-02', first: '2024-06' },
    { count: 6, firstDay: '2024-11-01', first: '2024-11' },
  ])('uses the $count complete months there are, and is Partial', async (months) => {
    const { count, firstDay, first } = months;
    await seedExpenses(firstDay, monthly(first));

    expect(await coverageOf()).toMatchObject({
      value: { unit: 'months', amount: 18 },
      reference: {
        kind: 'stretch',
        label: `Last ${count} complete months`,
        from: `${first}-01`,
        to: '2025-04-30',
      },
      confidence: {
        level: 'partial',
        reasons: [{ text: `The average is over ${count} complete months: there are not 12 yet.` }],
      },
    });
  });

  it.each([
    { firstDay: '2024-11-02', words: 'there are 5' },
    { firstDay: '2025-03-20', words: 'there is 1' },
    { firstDay: '2025-05-10', words: 'there are 0' },
  ])('is unavailable under 6 complete months ($words)', async ({ firstDay, words }) => {
    await seedExpenses(firstDay, [[firstDay, -50_000]]);

    expect(await coverageOf()).toMatchObject({
      value: null,
      reference: { label: 'Last 12 complete months', from: '2024-05-01', to: '2025-04-30' },
      confidence: {
        level: 'unavailable',
        reasons: [{ text: `It needs at least 6 complete months of Transactions: ${words}.` }],
      },
    });
  });

  it.each([
    { state: 'zero', expenses: [] },
    { state: 'negative', expenses: [['2025-01-15', 20_000] as const] },
  ])('is unavailable when Expense is $state', async ({ state, expenses }) => {
    await seedExpenses('2024-01-01', expenses);

    expect(await coverageOf()).toMatchObject({
      value: null,
      confidence: {
        level: 'unavailable',
        reasons: [{ text: `Expense is ${state} over these months.` }],
      },
    });
  });

  it.each([
    { state: 'zero', heldMinor: 0 },
    { state: 'negative', heldMinor: -10_000 },
  ])('is unavailable when Liquid assets are $state', async ({ state, heldMinor }) => {
    await seedExpenses('2024-01-01', monthly('2024-05'), heldMinor);

    expect(await coverageOf()).toMatchObject({
      value: null,
      confidence: { level: 'unavailable', reasons: [{ text: `Liquid assets are ${state}.` }] },
    });
  });

  it('stands in the key indicator row', async () => {
    await seedExpenses('2024-01-01', monthly('2024-05'));

    const { dimensions } = await readHealth(t.ctx);

    expect(dimensionOf({ dimensions }, 'liquidity').keyIndicatorId).toBe('liquidAssetCoverage');
  });
});

describe('Largest Account concentration', () => {
  it("is the largest Account's share of the positive balances, free Life policies among them", async () => {
    await seedHoldings();

    const concentration = indicatorOf(await readHealth(t.ctx), 'largestAccountConcentration');

    // 6'000.00 of 10'000.00: what the credit card owes is in neither.
    expect(concentration).toMatchObject({
      label: 'Largest Account concentration',
      value: { unit: 'percent', amount: 0.6 },
      reference: { kind: 'date', date: '2025-05-20' },
      confidence: { level: 'complete', reasons: [] },
    });
    // Whoever reads it, the Critique prompt included, never learns which Account.
    expect(JSON.stringify(concentration)).not.toContain('Household');
  });

  it('never takes a Life policy for an Account', async () => {
    await seedHoldings();
    await seedLifePolicy(t.ctx, 'Large', false, [['2025-01-01', 2_000_000]]);

    expect(indicatorOf(await readHealth(t.ctx), 'largestAccountConcentration').value).toEqual({
      unit: 'percent',
      amount: 0.2,
    });
  });

  it('is unavailable when no Account holds money', async () => {
    await seedExpenses('2024-01-01', [], -10_000);
    await seedLifePolicy(t.ctx, 'Free', false, [['2025-01-01', 200_000]]);

    expect(indicatorOf(await readHealth(t.ctx), 'largestAccountConcentration')).toMatchObject({
      value: null,
      confidence: {
        level: 'unavailable',
        reasons: [{ text: 'No Account in Liquid assets has a positive balance.' }],
      },
    });
  });
});
