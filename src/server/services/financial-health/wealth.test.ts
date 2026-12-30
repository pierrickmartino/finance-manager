import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, loadSection, openDrill, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth, SINCE_20_FEBRUARY } from '@test/support/financial-health';
import { dimensionOf } from '@/lib/financial-health/indicator';
import { seedEurRates } from '@test/support/fx';
import { seedLifePolicy, seedPensionAsset } from '@test/support/pension';
import { openTestAccount } from '@test/support/tax';
import { seedTransactions } from '@test/support/transactions';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import type { Account } from '../accounts';
import { listAttentionItems } from '../attention';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createCategory, createCategoryGroup } from '../categories';
import { addTranche, createMortgage } from '../mortgages';
import { createRealEstate, recordValuation } from '../real-estate';

/**
 * Financial health's Wealth accumulation (GLOSSARY). Today is 20 May 2025, and the Period the last
 * 90 days unless said: 20 February to 20 May 2025, so Net worth opens at the end of 19 February.
 */

const t = setupTestDatabase();

beforeEach(() => fixToday('2025-05-20'));
afterEach(() => {
  vi.useRealTimers();
});

const chf = (amount: number) => ({ unit: 'chf', amount });
const COMPLETE = { level: 'complete', reasons: [] };

/** A Real Estate given each `[date, amount in CHF minor units]` as a Valuation. */
async function seedRealEstate(
  name: string,
  valuations: readonly (readonly [date: string, amountMinor: number])[],
): Promise<string> {
  const { id } = await createRealEstate(t.ctx, { name });
  for (const [date, amountMinor] of valuations) {
    await recordValuation(t.ctx, id, { date, amountMinor });
  }
  return id;
}

/** A current Account opened on 1 January 2023 with its first Transaction, of nothing, a year later. */
async function seedHousehold(openingBalanceMinor: number): Promise<Account> {
  const account = await openTestAccount(t.ctx, 'Household', {
    openingBalanceMinor,
    openingDate: '2023-01-01',
  });
  await seedTransactions(t.ctx.db, account, [{ bookingDate: '2024-01-01', amountMinor: 0 }]);
  return account;
}

/**
 * A household every part of the bridge moves over the Period: 300.00 of Income and 100.00 spent,
 * EUR 1'000.00 going from 0.94 to 0.97, a chalet revalued from 900'000.00 to 950'000.00, and a loan
 * Account whose Balance snapshots fall from 600'000.00 to 599'000.00 owed.
 *
 * Net worth goes from 310'940.00 (10'000.00 + 940.00 + 900'000.00 − 600'000.00) to 362'170.00.
 */
async function seedEveryMove(): Promise<void> {
  const household = await seedHousehold(1_000_000);
  const opened = { openingDate: '2023-01-01' };
  await openTestAccount(t.ctx, 'Euros', {
    ...opened,
    currency: 'EUR',
    openingBalanceMinor: 100_000,
  });
  const loan = await openTestAccount(t.ctx, 'Loan', {
    ...opened,
    kind: 'loan',
    openingBalanceMinor: -60_000_000,
  });
  await recordBalanceSnapshot(t.ctx, {
    accountId: loan.id,
    date: '2025-04-01',
    balanceMinor: -59_900_000,
  });
  await seedEurRates(t.ctx, [
    ['2024-11-21', '0.9400'],
    ['2025-02-19', '0.9400'],
    ['2025-05-20', '0.9700'],
  ]);
  await seedRealEstate('Chalet', [
    ['2024-06-01', 90_000_000],
    ['2025-03-01', 95_000_000],
  ]);
  const pay = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const salary = await createCategory(t.ctx, { groupId: pay.id, name: 'Salary' });
  const food = await createCategory(t.ctx, { groupId: living.id, name: 'Food' });
  await seedClassified(t.ctx, household, [
    { bookingDate: '2025-03-25', amountMinor: 30_000, classify: { categoryId: salary.id } },
    { bookingDate: '2025-04-02', amountMinor: -10_000, classify: { categoryId: food.id } },
  ]);
}

const wealthOf = (health: FinancialHealth) => dimensionOf(health, 'wealth');

const valueIn = (health: FinancialHealth, id: string) => indicatorOf(health, id).value;

describe('Net worth', () => {
  it("is today's on Analytics, with its change and its growth over the Period", async () => {
    await seedEveryMove();

    const health = await readHealth(t.ctx);
    const { figures } = await loadSection(t.ctx, SINCE_20_FEBRUARY, 'keyFigures');
    const onAnalytics = figures.find(({ id }) => id === 'netWorth')!;

    expect(indicatorOf(health, 'netWorth')).toMatchObject({
      dimension: 'wealth',
      label: 'Net worth',
      value: chf(36_217_000),
      reference: { kind: 'date', date: '2025-05-20' },
      earlier: chf(31_094_000),
      change: { unit: 'chf', amount: 5_123_000, label: 'since 20 Feb 2025' },
      confidence: COMPLETE,
    });
    expect(indicatorOf(health, 'netWorthGrowth')).toMatchObject({
      label: 'Net worth growth',
      value: { unit: 'percent', amount: 5_123_000 / 31_094_000 },
      reference: { kind: 'period', from: '2025-02-20', to: '2025-05-20' },
      confidence: COMPLETE,
    });
    expect(onAnalytics.value).toBe(36_217_000);
    expect(onAnalytics.periodChange).toMatchObject({
      amount: 5_123_000,
      percent: 5_123_000 / 31_094_000,
    });
  });
});

describe('Net worth growth', () => {
  it.each([
    { state: 'negative', openingBalanceMinor: -500_000 },
    { state: 'zero', openingBalanceMinor: 0 },
  ])('is unavailable on a $state opening Net worth, whose change still shows', async (opening) => {
    const household = await seedHousehold(opening.openingBalanceMinor);
    await seedTransactions(t.ctx.db, household, [
      { bookingDate: '2025-03-25', amountMinor: 800_000 },
    ]);

    const health = await readHealth(t.ctx);

    const { value, confidence } = indicatorOf(health, 'netWorthGrowth');
    expect(value).toBeNull();
    expect(confidence.level).toBe('unavailable');
    expect(confidence.reasons[0]).toEqual({
      text: `Net worth was ${opening.state} on 19 Feb 2025.`,
    });
    expect(indicatorOf(health, 'netWorth').change).toMatchObject({
      amount: 800_000,
      percent: null,
    });
    expect(valueIn(health, 'netWorthChange')).toEqual(chf(800_000));
  });

  it('is unavailable past 1000%, where a % says nothing', async () => {
    const household = await seedHousehold(100);
    await seedTransactions(t.ctx.db, household, [
      { bookingDate: '2025-03-25', amountMinor: 800_000 },
    ]);

    expect(indicatorOf(await readHealth(t.ctx), 'netWorthGrowth')).toMatchObject({
      value: null,
      confidence: { level: 'unavailable' },
    });
  });
});

describe('the change in Net worth', () => {
  it("is broken into the Profit and loss's rows, which add up to it exactly", async () => {
    await seedEveryMove();

    const health = await readHealth(t.ctx);
    const { rows } = await loadSection(t.ctx, SINCE_20_FEBRUARY, 'profitAndLoss');

    const parts = {
      netCashFlow: 20_000,
      fxEffect: 3_000,
      valuationEffect: 5_000_000,
      otherBalanceChanges: 100_000,
    };
    for (const [id, amount] of Object.entries({ ...parts, netWorthChange: 5_123_000 })) {
      const row = rows.find((candidate) => candidate.id === id)!;
      expect(row.value).toBe(amount);
      expect(indicatorOf(health, id)).toMatchObject({
        label: row.label,
        value: chf(amount),
        reference: { kind: 'period', from: '2025-02-20', to: '2025-05-20' },
        earlier: row.earlier === null ? null : chf(row.earlier),
        change: row.change && { amount: row.change.amount, percent: row.change.percent },
      });
    }
    expect(Object.values(parts).reduce((sum, amount) => sum + amount, 0)).toBe(5_123_000);
  });

  it('is bridged from opening to closing Net worth', async () => {
    await seedEveryMove();

    expect(wealthOf(await readHealth(t.ctx)).netWorthBridge).toMatchObject({
      opening: { date: '2025-02-19', amount: 31_094_000 },
      steps: [
        { id: 'netCashFlow', label: 'Net cash flow', amount: 20_000 },
        { id: 'fxEffect', label: 'FX effect', amount: 3_000 },
        { id: 'valuationEffect', label: 'Valuation effect', amount: 5_000_000 },
        { id: 'otherBalanceChanges', label: 'Other balance changes', amount: 100_000 },
      ],
      closing: { date: '2025-05-20', amount: 36_217_000 },
    });
  });

  it('holds at zero every part the Profit and loss leaves out', async () => {
    const household = await seedHousehold(100_000);
    await seedTransactions(t.ctx.db, household, [
      { bookingDate: '2025-03-25', amountMinor: -30_000 },
    ]);

    const health = await readHealth(t.ctx);

    expect(wealthOf(health).netWorthBridge!.steps.map(({ amount }) => amount)).toEqual([
      -30_000, 0, 0, 0,
    ]);
    expect(valueIn(health, 'fxEffect')).toEqual(chf(0));
  });

  it('opens the Transactions behind Net cash flow', async () => {
    await seedEveryMove();

    const { href } = indicatorOf(await readHealth(t.ctx), 'netCashFlow');

    expect(await openDrill(t.ctx, href)).toMatchObject({ total: 2 });
  });

  it('stands in the key indicator row, compared as in the Profit and loss', async () => {
    await seedEveryMove();

    const health = await readHealth(t.ctx);

    expect(indicatorOf(health, 'netWorthChange').change).not.toBeNull();
  });

  it('says when it is not compared, as the Account data starts too late', async () => {
    await seedHousehold(100_000);

    const change = indicatorOf(await readHealth(t.ctx, 'all-time'), 'netWorthChange');

    expect(change).toMatchObject({
      value: chf(0),
      change: null,
      comparisonNote: 'Not compared: Account data starts 1 Jan 2023',
    });
  });

  it('never calls the Valuation effect performance', async () => {
    await seedEveryMove();

    const { description, calculation } = indicatorOf(await readHealth(t.ctx), 'valuationEffect');

    expect(JSON.stringify({ description, calculation })).not.toMatch(/\b(performance|gain)\b/i);
  });
});

describe('with no FX rate for anything held', () => {
  it('has no Net worth, never zero', async () => {
    await seedEurRates(t.ctx, [['2025-05-19', '0.9700']]);
    const dollars = await openTestAccount(t.ctx, 'Dollars', {
      currency: 'USD',
      openingBalanceMinor: 10_000,
    });
    await seedTransactions(t.ctx.db, dollars, [{ bookingDate: '2024-01-01', amountMinor: 0 }]);

    const health = await readHealth(t.ctx);

    for (const id of ['netWorth', 'netWorthGrowth', 'netWorthChange']) {
      expect(indicatorOf(health, id)).toMatchObject({
        value: null,
        change: null,
        confidence: {
          level: 'unavailable',
          reasons: [
            { text: 'No balance can be converted to CHF.' },
            { text: 'Dollars has no FX rate and is not counted.' },
          ],
        },
      });
    }
    expect(wealthOf(health).netWorthBridge).toBeNull();
  });
});

describe('Net worth including pension', () => {
  it('shows only when there are Pension assets', async () => {
    await seedHousehold(1_000_000);

    const ids = wealthOf(await readHealth(t.ctx)).indicators.map(({ id }) => id);

    expect(ids).toContain('netWorth');
    expect(ids).not.toContain('netWorthIncludingPension');
  });

  it("is Analytics', named in full, and leaves Net worth as it is", async () => {
    await seedHousehold(1_000_000);
    await seedPensionAsset(t.ctx, 'BVG', [['2024-02-20', 500_000]]);

    const health = await readHealth(t.ctx);
    const { pension } = await loadSection(t.ctx, SINCE_20_FEBRUARY, 'accountBalances');

    expect(indicatorOf(health, 'netWorthIncludingPension')).toMatchObject({
      label: 'Net worth including pension',
      value: chf(1_500_000),
      reference: { kind: 'date', date: '2025-05-20' },
      confidence: COMPLETE,
      href: '/accounts/pension?origin=financialHealth&originFrom=2025-02-20',
    });
    expect(pension!.netWorthIncludingPensionMinor).toBe(1_500_000);
    expect(valueIn(health, 'netWorth')).toEqual(chf(1_000_000));
  });

  it("is Partial once a Pension asset's value is over 15 months old, and Net worth is not", async () => {
    await seedHousehold(1_000_000);
    const { id } = await seedPensionAsset(t.ctx, 'BVG', [['2024-02-19', 500_000]]);

    const health = await readHealth(t.ctx);

    expect(indicatorOf(health, 'netWorthIncludingPension').confidence).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'BVG was last valued 19 Feb 2024, more than 15 months ago.',
          about: {
            kind: 'Pension asset',
            id,
            name: 'BVG',
            problem: 'was last valued 19 Feb 2024, more than 15 months ago',
          },
          link: {
            label: 'Update its value',
            href: `/accounts/pension/assets/${id}?origin=financialHealth&originFrom=2025-02-20`,
          },
        },
      ],
    });
    expect(indicatorOf(health, 'netWorth').confidence).toEqual(COMPLETE);
  });
});

describe('gross assets', () => {
  it("are split into the Account balances Card's subtotals, with their shares", async () => {
    await seedHousehold(3_000_000);
    await openTestAccount(t.ctx, 'Pillar', { kind: '3a', openingBalanceMinor: 1_000_000 });
    await openTestAccount(t.ctx, 'Loan', { kind: 'loan', openingBalanceMinor: -2_000_000 });
    await seedRealEstate('Chalet', [['2025-01-01', 6_000_000]]);

    const health = await readHealth(t.ctx);

    expect(wealthOf(health).grossAssets).toMatchObject({
      total: 10_000_000,
      parts: [
        { id: 'liquidAssets', label: 'Liquid assets', amount: 3_000_000, share: 0.3 },
        { id: 'locked', label: 'Locked', amount: 1_000_000, share: 0.1 },
        { id: 'realEstate', label: 'Real Estate', amount: 6_000_000, share: 0.6 },
      ],
      nettedNote: null,
    });
    expect(indicatorOf(health, 'grossAssets')).toMatchObject({
      label: 'Gross assets',
      value: chf(10_000_000),
      confidence: COMPLETE,
    });
  });

  it('say when negative balances are netted in them', async () => {
    await seedHousehold(3_000_000);
    await openTestAccount(t.ctx, 'Card', { kind: 'credit_card', openingBalanceMinor: -100_000 });

    const health = await readHealth(t.ctx);

    expect(wealthOf(health).grossAssets).toMatchObject({
      parts: [{ id: 'liquidAssets', amount: 2_900_000, share: 1 }],
      nettedNote:
        'Negative balances are netted in Liquid assets: what those Accounts owe is taken off.',
    });
  });

  it('give amounts only when Liquid assets are negative', async () => {
    await seedHousehold(-100_000);
    await seedRealEstate('Chalet', [['2025-01-01', 6_000_000]]);

    const health = await readHealth(t.ctx);

    expect(wealthOf(health).grossAssets).toMatchObject({
      total: 5_900_000,
      parts: [
        { id: 'liquidAssets', amount: -100_000, share: null },
        { id: 'realEstate', amount: 6_000_000, share: null },
      ],
    });
  });
});

/** A Mortgage owing `owedMinor` on a loan Account of its own, secured on the Real Estate named. */
async function seedMortgage(
  name: string,
  owedMinor: number,
  realEstateId: string | null,
): Promise<{ id: string; loan: Account }> {
  const loan = await openTestAccount(t.ctx, `${name} loan`, {
    kind: 'loan',
    openingBalanceMinor: -owedMinor,
    openingDate: '2023-01-01',
  });
  const { id } = await createMortgage(t.ctx, {
    name,
    realEstateId: realEstateId ?? (await seedRealEstate('Unnamed later', [])),
  });
  await addTranche(t.ctx, id, {
    accountId: loan.id,
    rateType: 'fixed',
    rateBasisPoints: 110,
    startDate: '2023-01-01',
    maturityDate: '2033-01-01',
    amountBorrowedMinor: owedMinor,
  });
  // Created before a Mortgage named its Real Estate: the app no longer makes one.
  if (realEstateId === null) {
    await t.ctx.db.query('UPDATE mortgage SET real_estate_id = NULL WHERE id = $1', [id]);
  }
  return { id, loan };
}

/** A Statement balance the Account's balance does not add up to. */
async function seedMismatch(account: Account): Promise<void> {
  await seedTransactions(t.ctx.db, account, [{ bookingDate: '2025-03-01', amountMinor: 0 }]);
  await recordBalanceSnapshot(t.ctx, {
    accountId: account.id,
    date: '2025-04-30',
    balanceMinor: 123,
  });
}

describe('Equity', () => {
  it("is every Real Estate's value less what is secured on it, a car loan never counted", async () => {
    await seedHousehold(1_000_000);
    const chalet = await seedRealEstate('Chalet', [['2025-01-01', 90_000_000]]);
    await seedRealEstate('Garage', [['2025-01-01', 5_000_000]]);
    await seedMortgage('Chalet loan', 60_000_000, chalet);
    const car = await openTestAccount(t.ctx, 'Car', { kind: 'loan', openingBalanceMinor: -900 });
    await seedMismatch(car);

    expect(indicatorOf(await readHealth(t.ctx), 'equity')).toMatchObject({
      label: 'Equity',
      value: chf(35_000_000),
      reference: { kind: 'date', date: '2025-05-20' },
      confidence: COMPLETE,
      href: '/mortgages?origin=financialHealth&originFrom=2025-02-20',
    });
  });

  it('is Partial with a Mortgage naming no Real Estate, which it leaves out', async () => {
    await seedHousehold(1_000_000);
    const chalet = await seedRealEstate('Chalet', [['2025-01-01', 90_000_000]]);
    await seedMortgage('Chalet loan', 60_000_000, chalet);
    const { id } = await seedMortgage('Old loan', 10_000_000, null);

    expect(indicatorOf(await readHealth(t.ctx), 'equity')).toMatchObject({
      value: chf(30_000_000),
      confidence: {
        level: 'partial',
        reasons: [
          {
            text: 'Old loan names no Real Estate and is not counted.',
            link: {
              label: 'Open the Mortgage',
              href: `/mortgages/${id}?origin=financialHealth&originFrom=2025-02-20`,
            },
          },
        ],
      },
    });
  });

  it("is Partial with a problem in its Mortgage's loan Account", async () => {
    await seedHousehold(1_000_000);
    const chalet = await seedRealEstate('Chalet', [['2025-01-01', 90_000_000]]);
    const { loan } = await seedMortgage('Chalet loan', 60_000_000, chalet);
    await openTestAccount(t.ctx, 'Euros', { currency: 'EUR', openingBalanceMinor: 100 });
    await seedMismatch(loan);

    const { confidence } = indicatorOf(await readHealth(t.ctx), 'equity');

    expect(confidence.reasons.map(({ text }) => text)).toEqual([
      expect.stringContaining('Chalet loan loan'),
    ]);
  });

  it('is left out with no Real Estate and no Mortgage', async () => {
    await seedHousehold(1_000_000);

    const ids = wealthOf(await readHealth(t.ctx)).indicators.map(({ id }) => id);

    expect(ids).not.toContain('equity');
  });
});

describe('Data confidence', () => {
  const partialIds = async () => {
    const { dimensions } = await readHealth(t.ctx);
    return dimensions
      .flatMap(({ indicators }) => indicators)
      .filter(({ confidence }) => confidence.level === 'partial')
      .map(({ id }) => id);
  };

  it('is Partial past 15 months without a Valuation, only where the value counts', async () => {
    await seedHousehold(1_000_000);
    const id = await seedRealEstate('Chalet', [['2024-02-19', 90_000_000]]);

    expect(indicatorOf(await readHealth(t.ctx), 'netWorth').confidence).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'Chalet was last valued 19 Feb 2024, more than 15 months ago.',
          about: {
            kind: 'Real Estate',
            id,
            name: 'Chalet',
            problem: 'was last valued 19 Feb 2024, more than 15 months ago',
          },
          link: {
            label: 'Add a Valuation',
            href: `/mortgages/real-estate/${id}?origin=financialHealth&originFrom=2025-02-20`,
          },
        },
      ],
    });
    expect(await partialIds()).toEqual([
      'debtToAssetRatio',
      'netWorth',
      'netWorthGrowth',
      'netWorthChange',
      'valuationEffect',
      'otherBalanceChanges',
      'grossAssets',
      'equity',
    ]);
  });

  it.each([
    { name: 'at 15 months', valuations: [['2024-02-20', 90_000_000]] as const },
    {
      name: 'once sold',
      valuations: [
        ['2020-01-01', 90_000_000],
        ['2023-01-01', 0],
      ] as const,
    },
    { name: 'before any Valuation', valuations: [] },
  ])('stays Complete $name', async ({ valuations }) => {
    await seedHousehold(1_000_000);
    await seedRealEstate('Chalet', valuations);

    expect(await partialIds()).toEqual([]);
  });

  it('makes no Attention item of an old Valuation', async () => {
    await seedHousehold(1_000_000);
    await seedRealEstate('Chalet', [['2024-02-19', 90_000_000]]);

    await readHealth(t.ctx);

    expect(JSON.stringify(await listAttentionItems(t.ctx, { today: '2025-05-20' }))).not.toContain(
      'Chalet',
    );
  });

  it("holds an old Life policy value and a CHF Account's problem against no FX effect", async () => {
    const household = await seedHousehold(1_000_000);
    await seedLifePolicy(t.ctx, 'Helvetia', false, [['2024-01-01', 100_000]]);
    await seedMismatch(household);

    const health = await readHealth(t.ctx);
    const reasonsOf = (id: string) =>
      indicatorOf(health, id).confidence.reasons.map(({ text }) => text);

    expect(reasonsOf('netWorth')).toHaveLength(2);
    expect(reasonsOf('fxEffect')).toEqual([]);
    expect(reasonsOf('valuationEffect')).toEqual([
      'Helvetia was last valued 1 Jan 2024, more than 15 months ago.',
    ]);
  });
});
