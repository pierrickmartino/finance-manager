import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { dimensionOf } from '@/lib/financial-health/indicator';
import { openTestAccount, seedStatement } from '@test/support/tax';
import type { DataConfidence } from '@/lib/financial-health/indicator';
import { type Account, getAccount } from '../accounts';
import { listAttentionItems, markAttentionSeen } from '../attention';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createCategory, createCategoryGroup } from '../categories';
import { createRealEstate, recordValuation } from '../real-estate';
import { editClassification } from '../transactions';

/**
 * Data confidence (GLOSSARY) of an indicator read from Transactions, seen on Profit. Today is
 * 20 May 2025: the Period reads 20 February to 20 May. The household's data is whole until a test
 * adds a problem: an Income of 1'000.00 and an Expense of 500.00, on an Account with no Import format.
 */

const t = setupTestDatabase();

/** Every page a reason opens leads back to Financial health over its Period. */
const ORIGIN = 'origin=financialHealth&originFrom=2025-02-20';

let household: Account;
let salaryId: string;
let groceriesId: string;

beforeEach(async () => {
  fixToday('2025-05-20');
  household = await openTestAccount(t.ctx, 'Household');
  const pay = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  salaryId = (await createCategory(t.ctx, { groupId: pay.id, name: 'Salary' })).id;
  groceriesId = (await createCategory(t.ctx, { groupId: living.id, name: 'Groceries' })).id;
  await seedClassified(t.ctx, household, [
    { bookingDate: '2024-11-01', amountMinor: 100_000, classify: { categoryId: salaryId } },
    { bookingDate: '2025-03-25', amountMinor: 100_000, classify: { categoryId: salaryId } },
    { bookingDate: '2025-04-10', amountMinor: -50_000, classify: { categoryId: groceriesId } },
  ]);
});

afterEach(() => {
  vi.useRealTimers();
});

const profitConfidence = async (): Promise<DataConfidence> =>
  indicatorOf(await readHealth(t.ctx), 'profit').confidence;

describe('an Account whose data is not current', () => {
  it('makes it Partial when never imported, linking to its Import form', async () => {
    const { id } = await seedAccount(t.ctx, 'UBS');

    expect(await profitConfidence()).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'UBS has no Import yet.',
          about: { kind: 'Account', id, name: 'UBS', problem: 'has no Import yet' },
          link: {
            label: 'Import a file',
            href: `/accounts/${id}?tab=manage&${ORIGIN}#import-file`,
          },
        },
      ],
    });
  });

  it('makes it Partial when Stale, saying where its data ends', async () => {
    const { id } = await seedAccount(t.ctx, 'UBS');
    await seedStatement(t.ctx.db, id, { to: '2025-03-31' });

    expect(await profitConfidence()).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'UBS is Stale: its data ends 31 Mar 2025.',
          about: {
            kind: 'Account',
            id,
            name: 'UBS',
            problem: 'is Stale: its data ends 31 Mar 2025',
          },
          link: {
            label: 'Import a file',
            href: `/accounts/${id}?tab=manage&${ORIGIN}#import-file`,
          },
        },
      ],
    });
  });

  it('leaves it Complete when its data is current', async () => {
    const { id } = await seedAccount(t.ctx, 'UBS');
    await seedStatement(t.ctx.db, id, { to: '2025-05-19' });

    expect(await profitConfidence()).toEqual({ level: 'complete', reasons: [] });
  });
});

describe('a Gap', () => {
  /** An Account whose Imports leave out the days between the two dates. */
  async function seedGap(lastBefore: string, firstAfter: string): Promise<Account> {
    const account = await seedAccount(t.ctx, 'UBS');
    await seedStatement(t.ctx.db, account.id, { from: '2024-11-01', to: lastBefore });
    await seedStatement(t.ctx.db, account.id, { from: firstAfter, to: '2025-05-19' });
    return account;
  }

  it("makes it Partial when it overlaps the indicator's dates by a day", async () => {
    const { id } = await seedGap('2025-01-31', '2025-02-21');

    expect(await profitConfidence()).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'UBS has a Gap: no Import covers 1 Feb – 20 Feb 2025.',
          about: { kind: 'Account', id, name: 'UBS', problem: 'has Gaps' },
          link: {
            label: 'Import a file',
            href: `/accounts/${id}?tab=manage&${ORIGIN}#import-file`,
          },
        },
      ],
    });
  });

  it("leaves it Complete when it ends the day before the indicator's dates", async () => {
    await seedGap('2025-01-31', '2025-02-20');

    expect(await profitConfidence()).toEqual({ level: 'complete', reasons: [] });
  });

  it("is one reason per Account, counting only the Gaps in the indicator's dates", async () => {
    const { id } = await seedGap('2025-01-31', '2025-02-10');
    // Splits the days from 10 February on in three, with two Gaps.
    await t.ctx.db.query("DELETE FROM import WHERE statement_from = '2025-02-10'");
    await seedStatement(t.ctx.db, id, { from: '2025-02-10', to: '2025-02-28' });
    await seedStatement(t.ctx.db, id, { from: '2025-03-10', to: '2025-03-31' });
    await seedStatement(t.ctx.db, id, { from: '2025-04-10', to: '2025-05-19' });

    expect((await profitConfidence()).reasons.map(({ text }) => text)).toEqual([
      'UBS has 2 Gaps: some days no Import covers.',
    ]);
  });
});

describe('a Statement balance mismatch', () => {
  it('makes it Partial, linking to the Ledger', async () => {
    await recordBalanceSnapshot(t.ctx, {
      accountId: household.id,
      date: '2025-04-30',
      balanceMinor: 1,
    });

    expect(await profitConfidence()).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'Household does not match its Statement balance of 30 Apr 2025.',
          about: {
            kind: 'Account',
            id: household.id,
            name: 'Household',
            problem: 'does not match its Statement balance of 30 Apr 2025',
          },
          link: {
            label: 'See its Ledger',
            href: `/accounts/${household.id}?period=all-time&tile=ledger&${ORIGIN}`,
          },
        },
      ],
    });
  });
});

describe('an amount with no FX rate', () => {
  it('makes it Partial, linking to the FX rates', async () => {
    const euros = await openTestAccount(t.ctx, 'Euros', { currency: 'EUR' });
    await seedClassified(t.ctx, euros, [
      { bookingDate: '2025-04-01', amountMinor: -900, classify: { categoryId: groceriesId } },
      { bookingDate: '2025-04-02', amountMinor: -900 },
    ]);

    expect(await profitConfidence()).toEqual({
      level: 'partial',
      reasons: [
        {
          text: '2 Transactions have no FX rate and are not counted.',
          about: {
            kind: 'FX rates',
            id: 'transactions',
            name: 'Some Transactions',
            problem: 'have no FX rate and are not counted',
          },
          link: {
            label: 'See the FX rates',
            href: '/accounts?origin=financialHealth&originFrom=2025-02-20',
          },
        },
      ],
    });
  });

  it.each([
    ["outside the indicator's dates", '2025-02-19', 'groceries'],
    ['of Capital', '2025-04-01', 'capital'],
  ] as const)('leaves it Complete when %s', async (_, bookingDate, category) => {
    const group = await createCategoryGroup(t.ctx, { name: 'Assets', type: 'capital' });
    const capital = await createCategory(t.ctx, { groupId: group.id, name: 'Property' });
    const euros = await openTestAccount(t.ctx, 'Euros', { currency: 'EUR' });
    const categoryId = category === 'capital' ? capital.id : groceriesId;
    await seedClassified(t.ctx, euros, [
      { bookingDate, amountMinor: -900, classify: { categoryId } },
    ]);

    expect((await profitConfidence()).level).toBe('complete');
  });
});

/** Income plus Expense is 1'500.00 over the dates: 1% of it is 15.00. */
describe('Unclassified money', () => {
  const unclassified = (...rows: readonly [bookingDate: string, amountMinor: number][]) =>
    seedClassified(
      t.ctx,
      household,
      rows.map(([bookingDate, amountMinor]) => ({ bookingDate, amountMinor })),
    );
  const link = {
    label: 'Classify it',
    href: `/transactions?from=2025-02-20&to=2025-05-20&unclassified=true&${ORIGIN}`,
  };

  it('makes it Partial above 1% of Income plus Expense, in and out added up', async () => {
    await unclassified(['2025-04-01', 1_000], ['2025-04-02', -501]);

    expect(await profitConfidence()).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'Unclassified money is above 1% of Income plus Expense',
          value: { unit: 'chf', amount: 1_501 },
          link,
        },
      ],
    });
  });

  it('is stated at exactly 1%, and leaves it Complete', async () => {
    await unclassified(['2025-04-01', 1_000], ['2025-04-02', -500]);

    expect(await profitConfidence()).toEqual({
      level: 'complete',
      reasons: [],
      note: {
        text: 'Unclassified money is not above 1% of Income plus Expense',
        value: { unit: 'chf', amount: 1_500 },
        link,
      },
    });
  });

  it("does not count outside the indicator's dates", async () => {
    await unclassified(['2025-02-19', 90_000]);

    expect(await profitConfidence()).toEqual({ level: 'complete', reasons: [] });
  });

  it('is given beside why a rate is unavailable, as it may be the cause', async () => {
    await t.ctx.db.query('DELETE FROM "transaction" WHERE booking_date = \'2025-03-25\'');
    await unclassified(['2025-03-25', 100_000]);

    const { value, confidence } = indicatorOf(await readHealth(t.ctx), 'profitRate');

    expect(value).toBeNull();
    expect(confidence.level).toBe('unavailable');
    expect(confidence.reasons.map(({ text }) => text)).toEqual([
      'Income is zero over this Period.',
      'Unclassified money is above 1% of Income plus Expense',
    ]);
  });
});

describe('what a flow indicator does not depend on', () => {
  it.each(['3a', 'loan'] as const)(
    'leaves it Complete whatever a %s Account lacks',
    async (kind) => {
      const { id } = await openTestAccount(t.ctx, 'Apart', { kind, importFormat: 'ubs_csv' });
      const euros = await openTestAccount(t.ctx, 'Apart in euros', { kind, currency: 'EUR' });
      await seedClassified(t.ctx, euros, [{ bookingDate: '2025-04-01', amountMinor: -900 }]);
      expect(await profitConfidence()).toEqual({ level: 'complete', reasons: [] });

      await seedStatement(t.ctx.db, id, { from: '2024-11-01', to: '2025-02-28' });
      await seedStatement(t.ctx.db, id, { from: '2025-03-10', to: '2025-03-31', balanceMinor: 7 });
      await seedClassified(t.ctx, (await getAccount(t.ctx, id))!, [
        { bookingDate: '2025-04-01', amountMinor: 90_000 },
      ]);
      expect(await profitConfidence()).toEqual({ level: 'complete', reasons: [] });
    },
  );

  it('leaves it Complete with an old Valuation', async () => {
    const { id } = await createRealEstate(t.ctx, { name: 'Flat' });
    await recordValuation(t.ctx, id, { date: '2020-01-01', amountMinor: 50_000_000 });

    expect(await profitConfidence()).toEqual({ level: 'complete', reasons: [] });
  });
});

describe('reading Financial health', () => {
  it('leaves which Attention items were read as it was', async () => {
    const today = '2025-05-20';
    const [id] = await seedClassified(t.ctx, household, [
      { bookingDate: '2025-04-01', amountMinor: -100 },
    ]);
    const unread = async () =>
      (await listAttentionItems(t.ctx, { today }))
        .filter(({ kind }) => kind === 'unclassified')
        .map((item) => item.unread);
    await readHealth(t.ctx);
    expect(await unread()).toEqual([true]);
    await markAttentionSeen(t.ctx, { today });

    // Listing the items now would forget that this one was read; the page must not.
    await editClassification(t.ctx, id!, { categoryId: groceriesId });
    await readHealth(t.ctx);
    await editClassification(t.ctx, id!, { categoryId: null });

    expect(await unread()).toEqual([false]);
  });
});

describe('Capital with no FX rate', () => {
  it('casts doubt on Net cash flow, which counts Capital, and none on Profit', async () => {
    const dollars = await openTestAccount(t.ctx, 'Dollars', { currency: 'USD' });
    const wealth = await createCategoryGroup(t.ctx, { name: 'Wealth', type: 'capital' });
    const { id: categoryId } = await createCategory(t.ctx, { groupId: wealth.id, name: 'Shares' });
    await seedClassified(t.ctx, dollars, [
      { bookingDate: '2025-04-01', amountMinor: -40_000, classify: { categoryId } },
    ]);

    const health = await readHealth(t.ctx);

    expect(indicatorOf(health, 'netCashFlow').confidence).toMatchObject({
      level: 'partial',
      reasons: [{ text: '1 Transaction has no FX rate and is not counted.' }],
    });
    for (const id of ['profit', 'profitRate', 'incomeToExpenseRatio']) {
      expect(indicatorOf(health, id).confidence.level, id).toBe('complete');
    }
  });
});

describe('a problem over the Comparison period only', () => {
  /** A Gap before the Period, and an Income and an Expense then to compare with. */
  async function seedEarlierGap(): Promise<void> {
    await seedClassified(t.ctx, household, [
      { bookingDate: '2024-12-10', amountMinor: 80_000, classify: { categoryId: salaryId } },
      { bookingDate: '2024-12-11', amountMinor: -45_000, classify: { categoryId: groceriesId } },
    ]);
    const { id } = await seedAccount(t.ctx, 'UBS');
    await seedStatement(t.ctx.db, id, { from: '2024-11-01', to: '2024-12-31' });
    await seedStatement(t.ctx.db, id, { from: '2025-01-11', to: '2025-05-19' });
  }

  it.each([
    'profit',
    'profitRate',
    'incomeToExpenseRatio',
    'largestExpenseCategories',
    'netCashFlow',
  ])('makes the change of %s Partial, its own value staying Complete', async (id) => {
    await seedEarlierGap();

    const { confidence, change } = indicatorOf(await readHealth(t.ctx), id);

    expect(confidence.level).toBe('complete');
    expect(change!.confidence).toMatchObject({
      level: 'partial',
      reasons: [{ text: 'UBS has a Gap: no Import covers 1 Jan – 10 Jan 2025.' }],
    });
  });

  it.each(['incomeGrowth', 'expenseGrowth'])(
    'makes %s Partial itself, its value reading both stretches',
    async (id) => {
      await seedEarlierGap();

      const { confidence, change } = indicatorOf(await readHealth(t.ctx), id);

      expect(confidence.level).toBe('partial');
      expect(change!.confidence).toEqual(confidence);
    },
  );

  it('makes the Category increases and decreases Partial', async () => {
    await seedEarlierGap();

    const { dimensions } = await readHealth(t.ctx);

    const { categoryChanges } = dimensionOf({ dimensions }, 'spendingStructure');
    expect(categoryChanges.confidence.level).toBe('partial');
  });

  it('gives every change of the page its Data confidence', async () => {
    await seedEarlierGap();

    const { dimensions } = await readHealth(t.ctx);

    const changes = dimensions.flatMap(({ indicators }) =>
      indicators.flatMap(({ id, change }) => (change ? [{ id, ...change }] : [])),
    );
    expect(changes.length).toBeGreaterThan(7);
    for (const { id, confidence } of changes) expect(confidence, id).toBeDefined();
  });
});
