import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, openDrill, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { dimensionOf } from '@/lib/financial-health/indicator';
import { createSecuredMortgage, seedOwingMortgage } from '@test/support/mortgages';
import { openTestAccount } from '@test/support/tax';
import { seedTransactions } from '@test/support/transactions';
import type { PeriodPreset } from '@/lib/analytics/period';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import { totalEquity } from '@/lib/mortgages/equity';
import type { Account } from '../accounts';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createCategory, createCategoryGroup } from '../categories';
import { listMortgagesOverview, type TrancheTermsInput } from '../mortgages';
import { createRealEstate, recordValuation } from '../real-estate';

/**
 * Financial health's Debt and financing (GLOSSARY). Today is 20 May 2025, so the Rate stress test's
 * last 12 months are 21 May 2024 to 20 May 2025, whatever the Period.
 */

const t = setupTestDatabase();

beforeEach(() => fixToday('2025-05-20'));
afterEach(() => {
  vi.useRealTimers();
});

const chf = (amount: number) => ({ unit: 'chf', amount });
const COMPLETE = { level: 'complete', reasons: [] };

/** A current Account holding `balanceMinor`, whose Transactions start on `firstBooking`. */
async function seedHousehold(balanceMinor: number, firstBooking = '2024-01-01'): Promise<Account> {
  const account = await openTestAccount(t.ctx, 'Household', {
    openingBalanceMinor: balanceMinor,
    openingDate: '2023-01-01',
  });
  await seedTransactions(t.ctx.db, account, [{ bookingDate: firstBooking, amountMinor: 0 }]);
  return account;
}

/** A Real Estate worth `valueMinor` since 1 January 2025; none given, it has no Valuation. */
async function seedRealEstate(name: string, valueMinor?: number): Promise<string> {
  const { id } = await createRealEstate(t.ctx, { name });
  if (valueMinor !== undefined) {
    await recordValuation(t.ctx, id, { date: '2025-01-01', amountMinor: valueMinor });
  }
  return id;
}

const debtOf = (health: FinancialHealth) => dimensionOf(health, 'debt');

describe('Debt-to-asset ratio', () => {
  it("is the Account balances Card's Debt over its Liquid assets, Locked and Real Estate", async () => {
    await seedHousehold(3_000_000);
    await openTestAccount(t.ctx, 'Pillar', { kind: '3a', openingBalanceMinor: 1_000_000 });
    await seedRealEstate('Chalet', 6_000_000);
    await openTestAccount(t.ctx, 'Car', { kind: 'loan', openingBalanceMinor: -2_500_000 });

    const health = await readHealth(t.ctx);

    expect(debtOf(health).keyIndicatorId).toBe('debtToAssetRatio');
    expect(indicatorOf(health, 'debtToAssetRatio')).toMatchObject({
      label: 'Debt-to-asset ratio',
      value: { unit: 'percent', amount: 0.25 },
      reference: { kind: 'date', date: '2025-05-20' },
      confidence: COMPLETE,
      calculation: {
        inputs: [
          { label: 'Debt', value: chf(2_500_000) },
          { label: 'Liquid assets', value: chf(3_000_000) },
          { label: 'Locked', value: chf(1_000_000) },
          { label: 'Real Estate', value: chf(6_000_000) },
        ],
      },
    });
  });

  it('is zero with no debt', async () => {
    await seedHousehold(3_000_000);

    expect(indicatorOf(await readHealth(t.ctx), 'debtToAssetRatio')).toMatchObject({
      value: { unit: 'percent', amount: 0 },
      confidence: COMPLETE,
    });
  });

  it('is unavailable when a subtotal is negative, though the sum is not', async () => {
    await seedHousehold(-100_000);
    await seedRealEstate('Chalet', 6_000_000);

    expect(indicatorOf(await readHealth(t.ctx), 'debtToAssetRatio')).toMatchObject({
      value: null,
      confidence: {
        level: 'unavailable',
        reasons: [{ text: 'The Liquid assets subtotal is negative.' }],
      },
    });
  });

  it('is unavailable when the subtotals add up to zero', async () => {
    await seedHousehold(0);
    await openTestAccount(t.ctx, 'Car', { kind: 'loan', openingBalanceMinor: -900 });

    expect(indicatorOf(await readHealth(t.ctx), 'debtToAssetRatio')).toMatchObject({
      value: null,
      confidence: {
        level: 'unavailable',
        reasons: [{ text: 'Liquid assets, Locked and Real Estate add up to zero.' }],
      },
    });
  });

  it('is unavailable, never zero, when no loan has an FX rate', async () => {
    await seedHousehold(3_000_000);
    await openTestAccount(t.ctx, 'Euro loan', {
      kind: 'loan',
      currency: 'EUR',
      openingBalanceMinor: -900,
    });

    const { value, confidence } = indicatorOf(await readHealth(t.ctx), 'debtToAssetRatio');

    expect(value).toBeNull();
    expect(confidence.reasons[0]).toEqual({
      text: 'No loan has an FX rate to convert what it owes to CHF.',
    });
  });
});

/** A loan Account's Statement balance its Transactions do not add up to. */
async function seedMismatch(account: Account): Promise<void> {
  await seedTransactions(t.ctx.db, account, [{ bookingDate: '2025-03-01', amountMinor: 0 }]);
  await recordBalanceSnapshot(t.ctx, {
    accountId: account.id,
    date: '2025-04-30',
    balanceMinor: 123,
  });
}

/** Two Mortgages, one with a SARON Tranche, on a Chalet and a Flat, and a car loan beside them. */
async function seedMortgages(): Promise<void> {
  await seedHousehold(10_000_000);
  await seedOwingMortgage(t.ctx, {
    name: 'Home',
    owedMinor: 50_000_000,
    realEstateId: await seedRealEstate('Chalet', 90_000_000),
  });
  await seedOwingMortgage(t.ctx, {
    name: 'Flat',
    owedMinor: 30_000_000,
    realEstateId: await seedRealEstate('Flat building', 70_000_000),
    terms: { rateType: 'saron', maturityDate: '2027-06-30' },
  });
  await openTestAccount(t.ctx, 'Mortgage for the car', {
    kind: 'loan',
    openingBalanceMinor: -5_000_000,
  });
}

const MORTGAGES = '/mortgages?origin=financialHealth&originPeriod=rolling-90-days';

describe('the Mortgages', () => {
  it("say what the Mortgages page's totals do, a loan outside any Mortgage never counted", async () => {
    await seedMortgages();

    const health = await readHealth(t.ctx);

    const { totals, realEstate } = await listMortgagesOverview(t.ctx, { date: '2025-05-20' });
    expect(totals.outstandingBalanceMinor).toBe(-80_000_000);
    expect(totalEquity(realEstate)).toBe(80_000_000);
    expect(totals.loanToValue).toBe(0.5);
    const common = { reference: { kind: 'date', date: '2025-05-20' }, confidence: COMPLETE };
    expect(indicatorOf(health, 'outstandingBalance')).toMatchObject({
      ...common,
      value: chf(80_000_000),
    });
    expect(indicatorOf(health, 'loanToValue')).toMatchObject({
      ...common,
      value: { unit: 'percent', amount: 0.5 },
    });
    expect(indicatorOf(health, 'mortgageEquity')).toMatchObject({
      ...common,
      label: 'Equity',
      value: chf(80_000_000),
    });
    expect(indicatorOf(health, 'nextMaturityDate')).toMatchObject({
      ...common,
      value: { unit: 'date', date: '2027-06-30' },
    });
  });

  it('count one naming no Real Estate in the Outstanding balance only, the others Partial', async () => {
    await seedHousehold(1_000_000);
    const chalet = await seedRealEstate('Chalet', 90_000_000);
    await seedOwingMortgage(t.ctx, { name: 'Home', owedMinor: 45_000_000, realEstateId: chalet });
    await seedOwingMortgage(t.ctx, { name: 'Old', owedMinor: 10_000_000, realEstateId: null });

    const health = await readHealth(t.ctx);

    const leftOut = {
      level: 'partial',
      reasons: [{ text: 'Old names no Real Estate and is not counted.' }],
    };
    expect(indicatorOf(health, 'outstandingBalance')).toMatchObject({
      value: chf(55_000_000),
      confidence: COMPLETE,
    });
    expect(indicatorOf(health, 'loanToValue')).toMatchObject({
      value: { unit: 'percent', amount: 0.5 },
      confidence: leftOut,
    });
    expect(indicatorOf(health, 'mortgageEquity')).toMatchObject({
      value: chf(45_000_000),
      confidence: leftOut,
    });
  });

  it('are Partial for the loan Accounts they read, and no other', async () => {
    await seedHousehold(1_000_000);
    const chalet = await seedRealEstate('Chalet', 90_000_000);
    const { loan } = await seedOwingMortgage(t.ctx, {
      name: 'Home',
      owedMinor: 45_000_000,
      realEstateId: chalet,
    });
    await seedMismatch(loan);
    const car = await openTestAccount(t.ctx, 'Car', { kind: 'loan', openingBalanceMinor: -900 });
    await seedMismatch(car);

    const health = await readHealth(t.ctx);

    const reasonsOf = (id: string) =>
      indicatorOf(health, id).confidence.reasons.map(({ text }) => text);
    const homeOnly = [expect.stringMatching(/^Home loan/)];
    for (const id of ['outstandingBalance', 'loanToValue', 'mortgageEquity', 'nextMaturityDate']) {
      expect(reasonsOf(id), id).toEqual(homeOnly);
    }
    expect(reasonsOf('debtToAssetRatio')).toHaveLength(2);
  });

  it('are Partial while a Real Estate securing one has no Valuation', async () => {
    await seedHousehold(1_000_000);
    await seedRealEstate('Garage', 10_000_000);
    const chalet = await seedRealEstate('Chalet');
    await seedOwingMortgage(t.ctx, { name: 'Home', owedMinor: 5_000_000, realEstateId: chalet });

    const health = await readHealth(t.ctx);

    const confidence = {
      level: 'partial',
      reasons: [
        {
          text: 'Chalet has no Valuation and counts for nothing.',
          link: { label: 'Add a Valuation' },
        },
      ],
    };
    expect(indicatorOf(health, 'loanToValue')).toMatchObject({ confidence });
    expect(indicatorOf(health, 'mortgageEquity')).toMatchObject({ confidence });
  });

  it('have no Loan-to-value with no Real Estate value, and no date once none is ahead', async () => {
    await seedHousehold(1_000_000);
    await seedOwingMortgage(t.ctx, {
      name: 'Home',
      owedMinor: 5_000_000,
      realEstateId: await seedRealEstate('Chalet'),
      terms: { rateType: 'saron', maturityDate: null },
    });

    const health = await readHealth(t.ctx);

    expect(indicatorOf(health, 'loanToValue')).toMatchObject({
      value: null,
      confidence: { level: 'unavailable' },
    });
    expect(indicatorOf(health, 'nextMaturityDate')).toMatchObject({
      value: null,
      confidence: {
        level: 'unavailable',
        reasons: [{ text: 'No open Tranche has a Maturity date ahead.' }],
      },
    });
  });

  it('are left out with no Mortgage, the Debt-to-asset ratio staying', async () => {
    await seedHousehold(1_000_000);
    await openTestAccount(t.ctx, 'Car', { kind: 'loan', openingBalanceMinor: -100_000 });
    await seedRealEstate('Chalet', 90_000_000);

    const { indicators, mortgageRisk } = debtOf(await readHealth(t.ctx));

    expect(indicators.map(({ id }) => id)).toEqual(['debtToAssetRatio']);
    expect(mortgageRisk).toBeNull();
  });
});

describe('Interest sensitivity', () => {
  it('is 1% of the Outstanding balance, a year', async () => {
    await seedMortgages();

    expect(indicatorOf(await readHealth(t.ctx), 'interestSensitivity')).toMatchObject({
      label: 'Interest sensitivity',
      value: chf(800_000),
      reference: { kind: 'date', date: '2025-05-20' },
      confidence: COMPLETE,
    });
  });
});

/** The Categories a year's Income, Expense and Mortgage interest are booked under. */
async function seedCategories() {
  const pay = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const [salary, food, interest] = [
    await createCategory(t.ctx, { groupId: pay.id, name: 'Salary' }),
    await createCategory(t.ctx, { groupId: living.id, name: 'Food' }),
    await createCategory(t.ctx, { groupId: living.id, name: 'Mortgage interest' }),
  ];
  return { salary: salary.id, food: food.id, interest: interest.id };
}

/**
 * A Mortgage of CHF 800'000.00 and a year with 90'000.00 of Income, 12'000.00 of Mortgage interest
 * and `spentMinor` of other Expense: by default a Profit of 28'000.00.
 */
async function seedYear({
  spentMinor = 5_000_000,
  firstBooking,
  terms,
}: {
  spentMinor?: number;
  firstBooking?: string;
  terms?: Partial<TrancheTermsInput>;
} = {}) {
  const household = await seedHousehold(10_000_000, firstBooking);
  const home = await seedOwingMortgage(t.ctx, {
    name: 'Home',
    owedMinor: 80_000_000,
    realEstateId: await seedRealEstate('Chalet', 160_000_000),
    terms,
  });
  const categories = await seedCategories();
  const { salary, food, interest } = categories;
  await seedClassified(t.ctx, household, [
    { bookingDate: '2025-05-19', amountMinor: 9_000_000, classify: { categoryId: salary } },
    { bookingDate: '2025-05-19', amountMinor: -spentMinor, classify: { categoryId: food } },
    {
      bookingDate: '2025-05-19',
      amountMinor: -1_200_000,
      classify: { categoryId: interest, trancheId: home.trancheId },
    },
  ]);
  return { household, home, categories };
}

const headroom = async (preset?: PeriodPreset) =>
  indicatorOf(await readHealth(t.ctx, preset), 'rateHeadroom');

describe('Rate headroom', () => {
  it("is how many points the last 12 months' Profit covers, whatever the Period", async () => {
    await seedYear();

    const expected = {
      label: 'Rate headroom',
      value: { unit: 'percentagePoints', amount: 0.035 },
      reference: {
        kind: 'stretch',
        label: 'Last 12 months',
        from: '2024-05-21',
        to: '2025-05-20',
      },
      confidence: COMPLETE,
    };
    expect(await headroom()).toMatchObject(expected);
    expect(await headroom('year-to-date')).toMatchObject(expected);
  });

  it('opens the Transactions of that Profit, and the Rate stress test', async () => {
    const { household, categories } = await seedYear();
    await seedClassified(t.ctx, household, [
      { bookingDate: '2024-05-20', amountMinor: 700, classify: { categoryId: categories.salary } },
    ]);

    const { calculation, links } = await headroom();

    const profit = calculation.inputs.find(({ label }) => label === 'Profit')!;
    expect(profit.value).toEqual(chf(2_800_000));
    const { transactions } = await openDrill(t.ctx, profit.href!);
    expect(transactions.map(({ amountMinor }) => amountMinor).sort((a, b) => a - b)).toEqual([
      -5_000_000, -1_200_000, 9_000_000,
    ]);
    expect(links).toEqual([
      { label: 'Try a rate in the Rate stress test', href: `${MORTGAGES}#rate-stress` },
    ]);
  });

  it.each([
    ['zero', 7_800_000],
    ['negative', 8_000_000],
  ])('is unavailable with a Profit that is %s', async (word, spentMinor) => {
    await seedYear({ spentMinor });

    expect(await headroom()).toMatchObject({
      value: null,
      confidence: {
        level: 'unavailable',
        reasons: [{ text: `Profit over the last 12 months is ${word}.` }],
      },
    });
  });

  const expectWithheld = async (why: string) => {
    const { value, confidence } = await headroom();
    expect(value).toBeNull();
    expect(confidence.level).toBe('unavailable');
    expect(confidence.reasons[0]).toEqual({ text: `The Rate stress test withholds it: ${why}.` });
  };

  it('is withheld while the Transactions cover too little of the 12 months', async () => {
    await seedYear({ firstBooking: '2025-03-01' });

    await expectWithheld('the Transactions do not cover the last 12 months');
  });

  it('is withheld when an Expense of the 12 months has no FX rate', async () => {
    const { categories } = await seedYear();
    const euros = await openTestAccount(t.ctx, 'Euros', { currency: 'EUR' });
    await seedClassified(t.ctx, euros, [
      { bookingDate: '2025-02-01', amountMinor: -900, classify: { categoryId: categories.food } },
    ]);

    await expectWithheld('an amount of the last 12 months has no FX rate to CHF');
  });

  it('is withheld when the debt is well above its average over the 12 months', async () => {
    await seedYear();
    await seedOwingMortgage(t.ctx, {
      name: 'New',
      owedMinor: 40_000_000,
      realEstateId: null,
      terms: { startDate: '2025-04-01' },
    });

    await expectWithheld('today’s debt is over a tenth above its average over the last 12 months');
  });

  it('is withheld when a Mortgage owes something with no interest booked', async () => {
    await seedYear();
    await seedOwingMortgage(t.ctx, { name: 'Flat', owedMinor: 100_000, realEstateId: null });

    await expectWithheld('no Mortgage interest was booked in the last 12 months for Flat');
  });

  it('is unavailable when a loan has no FX rate, as the Outstanding balance is', async () => {
    await seedHousehold(1_000_000);
    await seedOwingMortgage(t.ctx, {
      name: 'Euro',
      owedMinor: 100_000,
      realEstateId: null,
      currency: 'EUR',
    });

    const health = await readHealth(t.ctx);

    const reasons = [{ text: 'A Mortgage has no FX rate to convert what it owes to CHF.' }];
    for (const id of ['outstandingBalance', 'interestSensitivity', 'rateHeadroom']) {
      const { value, confidence } = indicatorOf(health, id);
      expect(value, id).toBeNull();
      expect(confidence.reasons.slice(0, 1), id).toEqual(reasons);
    }
    expect(indicatorOf(health, 'nextMaturityDate')).toMatchObject({
      value: { unit: 'date', date: '2033-01-01' },
      confidence: COMPLETE,
    });
  });

  it('is unavailable once the Mortgages owe nothing', async () => {
    await seedHousehold(1_000_000);
    await createSecuredMortgage(t.ctx, { name: 'Repaid' });

    expect(await headroom()).toMatchObject({
      value: null,
      confidence: { reasons: [{ text: 'The Mortgages owe nothing today.' }] },
    });
  });

  it('adds the reasons of the flows it reads, which no other figure takes', async () => {
    const { household } = await seedYear();
    await seedTransactions(t.ctx.db, household, [
      { bookingDate: '2025-01-15', amountMinor: -1_000_000 },
    ]);

    const health = await readHealth(t.ctx);

    expect(indicatorOf(health, 'rateHeadroom')).toMatchObject({
      value: { unit: 'percentagePoints', amount: 0.035 },
      confidence: {
        level: 'partial',
        reasons: [{ text: expect.stringMatching(/^Unclassified money/) }],
      },
    });
    expect(indicatorOf(health, 'outstandingBalance').confidence).toEqual(COMPLETE);
  });
});

describe('what the page says of a rise in rates', () => {
  it('gives the part in SARON Tranches today, and the way to the Rate stress test', async () => {
    await seedMortgages();

    expect(debtOf(await readHealth(t.ctx)).mortgageRisk).toEqual({
      saron: { amount: 30_000_000, share: 0.375 },
      rateStressHref: `${MORTGAGES}#rate-stress`,
    });
  });
});
