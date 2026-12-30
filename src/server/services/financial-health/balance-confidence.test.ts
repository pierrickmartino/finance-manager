import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixToday, seedAccount, seedClassified } from '@test/support/analytics';
import { setupTestDatabase } from '@test/support/db';
import { indicatorOf, readHealth } from '@test/support/financial-health';
import { seedEurRates } from '@test/support/fx';
import { seedLifePolicy } from '@test/support/pension';
import { openTestAccount, seedStatement } from '@test/support/tax';
import { seedTransactions } from '@test/support/transactions';
import type { DataConfidence } from '@/lib/financial-health/indicator';
import type { Account } from '../accounts';
import { recordBalanceSnapshot } from '../balance-snapshots';
import { createCategory, createCategoryGroup } from '../categories';

/**
 * Data confidence (GLOSSARY) of an indicator read from today's balances, seen on Liquid assets,
 * and of Liquid asset coverage, which reads Transactions too. Today is 20 May 2025. The
 * household's data is whole until a test adds a problem: 500.00 of Expense in each of the last 12
 * complete months, on an Account with no Import format.
 */

const t = setupTestDatabase();

const COMPLETE = { level: 'complete', reasons: [] };

let household: Account;

beforeEach(async () => {
  fixToday('2025-05-20');
  household = await openTestAccount(t.ctx, 'Household', { openingBalanceMinor: 2_000_000 });
  const living = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
  const { id: categoryId } = await createCategory(t.ctx, { groupId: living.id, name: 'Food' });
  await seedTransactions(t.ctx.db, household, [{ bookingDate: '2024-01-01', amountMinor: 0 }]);
  await seedClassified(t.ctx, household, [
    { bookingDate: '2024-06-15', amountMinor: -300_000, classify: { categoryId } },
    { bookingDate: '2025-02-15', amountMinor: -300_000, classify: { categoryId } },
  ]);
});

afterEach(() => {
  vi.useRealTimers();
});

const confidenceOf = async (id: string): Promise<DataConfidence> =>
  indicatorOf(await readHealth(t.ctx), id).confidence;

const reasonsOf = async (id: string): Promise<string[]> =>
  (await confidenceOf(id)).reasons.map(({ text }) => text);

const importLink = ({ id }: Account) => ({
  label: 'Import a file',
  href: `/accounts/${id}?tab=manage&origin=financialHealth&originFrom=2025-02-20#import-file`,
});

/** An Account whose Imports leave out 1 to 20 February 2025. */
async function seedGap(): Promise<Account> {
  const account = await seedAccount(t.ctx, 'UBS');
  await seedStatement(t.ctx.db, account.id, { from: '2024-01-01', to: '2025-01-31' });
  await seedStatement(t.ctx.db, account.id, { from: '2025-02-21', to: '2025-05-19' });
  return account;
}

/** A Statement balance the Account's Transactions don't add up to, on 30 April 2025. */
const seedMismatch = ({ id }: Account) =>
  recordBalanceSnapshot(t.ctx, { accountId: id, date: '2025-04-30', balanceMinor: 123 });

describe('an Account problem', () => {
  it('makes a balance Partial when the Account was never imported', async () => {
    const account = await seedAccount(t.ctx, 'UBS');

    expect(await confidenceOf('liquidAssets')).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'UBS has no Import yet.',
          about: { kind: 'Account', id: account.id, name: 'UBS', problem: 'has no Import yet' },
          link: importLink(account),
        },
      ],
    });
  });

  it('makes a balance Partial when the Account is Stale', async () => {
    const account = await seedAccount(t.ctx, 'UBS');
    await seedStatement(t.ctx.db, account.id, { to: '2025-03-31' });

    expect(await confidenceOf('liquidAssets')).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'UBS is Stale: its data ends 31 Mar 2025.',
          about: {
            kind: 'Account',
            id: account.id,
            name: 'UBS',
            problem: 'is Stale: its data ends 31 Mar 2025',
          },
          link: importLink(account),
        },
      ],
    });
  });

  it('leaves a balance Complete with a Gap the balance adds up over', async () => {
    await seedGap();

    expect(await confidenceOf('liquidAssets')).toEqual(COMPLETE);
  });

  it('makes a balance Partial with a mismatch, any Gap told with it', async () => {
    const account = await seedGap();
    await seedTransactions(t.ctx.db, account, [{ bookingDate: '2025-03-01', amountMinor: 1 }]);
    await seedMismatch(account);
    await seedMismatch(household);

    expect((await reasonsOf('liquidAssets')).toSorted()).toEqual([
      'Household does not match its Statement balance of 30 Apr 2025.',
      'UBS does not match its Statement balance of 30 Apr 2025.',
      'UBS has a Gap: no Import covers 1 Feb – 20 Feb 2025.',
    ]);
  });

  it('counts only against the figures its balance is in', async () => {
    const pillar = await openTestAccount(t.ctx, 'Pillar', { kind: '3a' });
    const loan = await openTestAccount(t.ctx, 'Loan', { kind: 'loan' });
    for (const account of [pillar, loan]) {
      await seedTransactions(t.ctx.db, account, [{ bookingDate: '2025-03-01', amountMinor: 1 }]);
      await seedMismatch(account);
    }

    expect(await confidenceOf('liquidAssets')).toEqual(COMPLETE);
  });

  it('makes the Largest Account concentration Partial too', async () => {
    await seedAccount(t.ctx, 'UBS');

    expect(await reasonsOf('largestAccountConcentration')).toEqual(['UBS has no Import yet.']);
  });
});

describe('the FX rates', () => {
  const openEuros = (openingBalanceMinor = 10_000) =>
    openTestAccount(t.ctx, 'Euros', { currency: 'EUR', openingBalanceMinor });
  const link = {
    label: 'See the FX rates',
    href: '/accounts?origin=financialHealth&originFrom=2025-02-20',
  };

  it('make a balance Partial when Stale and a foreign Currency is held', async () => {
    await seedEurRates(t.ctx, [['2025-04-01', '0.95']]);
    await openEuros();

    expect(await confidenceOf('liquidAssets')).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'The FX rates are Stale. The newest FX rate is from 2025-04-01.',
          about: {
            kind: 'FX rates',
            id: 'stale',
            name: 'The FX rates',
            problem: 'are Stale. The newest FX rate is from 2025-04-01',
          },
          link,
        },
      ],
    });
  });

  it.each([
    { holding: 'only CHF is held', openingBalanceMinor: null },
    { holding: 'the foreign Account is empty', openingBalanceMinor: 0 },
  ])('leave it Complete when Stale and $holding', async ({ openingBalanceMinor }) => {
    await seedEurRates(t.ctx, [['2025-04-01', '0.95']]);
    if (openingBalanceMinor !== null) await openEuros(openingBalanceMinor);

    expect(await confidenceOf('liquidAssets')).toEqual(COMPLETE);
  });

  it('leave it Complete when current', async () => {
    await seedEurRates(t.ctx, [['2025-05-19', '0.95']]);
    await openEuros();

    expect(await confidenceOf('liquidAssets')).toEqual(COMPLETE);
  });

  it('make it Partial when an Account has none', async () => {
    await seedEurRates(t.ctx, [['2025-05-19', '0.95']]);
    const { id } = await openTestAccount(t.ctx, 'Dollars', {
      currency: 'USD',
      openingBalanceMinor: 10_000,
    });

    expect(await confidenceOf('liquidAssets')).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'Dollars has no FX rate and is not counted.',
          about: {
            kind: 'Account',
            id,
            name: 'Dollars',
            problem: 'has no FX rate and is not counted',
          },
          link,
        },
      ],
    });
  });
});

describe("a Life policy's value", () => {
  it('makes a balance Partial once more than 15 months old', async () => {
    const { id } = await seedLifePolicy(t.ctx, 'Helvetia', false, [['2024-02-19', 100_000]]);

    expect(await confidenceOf('liquidAssets')).toEqual({
      level: 'partial',
      reasons: [
        {
          text: 'Helvetia was last valued 19 Feb 2024, more than 15 months ago.',
          about: {
            kind: 'Life policy',
            id,
            name: 'Helvetia',
            problem: 'was last valued 19 Feb 2024, more than 15 months ago',
          },
          link: {
            label: 'Update its value',
            href: `/accounts/pension/life-policies/${id}?origin=financialHealth&originFrom=2025-02-20`,
          },
        },
      ],
    });
  });

  it('leaves it Complete at 15 months, or when tied to 3a', async () => {
    await seedLifePolicy(t.ctx, 'Helvetia', false, [['2024-02-20', 100_000]]);
    await seedLifePolicy(t.ctx, 'Tied', true, [['2023-01-01', 100_000]]);

    expect(await confidenceOf('liquidAssets')).toEqual(COMPLETE);
  });
});

describe('Unclassified money', () => {
  it("counts against coverage over its own 12 months, never against a balance or the Period's days", async () => {
    // In the 12 complete months, before the Period's 90 days.
    await seedTransactions(t.ctx.db, household, [
      { bookingDate: '2024-07-01', amountMinor: -9_000 },
    ]);

    expect(await confidenceOf('liquidAssets')).toEqual(COMPLETE);
    expect(await confidenceOf('profit')).toEqual(COMPLETE);
    expect(await reasonsOf('liquidAssetCoverage')).toEqual([
      'Unclassified money is above 1% of Income plus Expense',
    ]);
  });

  it('leaves coverage Complete outside its months', async () => {
    await seedTransactions(t.ctx.db, household, [
      { bookingDate: '2024-04-30', amountMinor: -9_000 },
      { bookingDate: '2025-05-01', amountMinor: -9_000 },
    ]);

    expect(await confidenceOf('liquidAssetCoverage')).toEqual(COMPLETE);
  });
});

describe('Liquid asset coverage', () => {
  it('takes the reasons of its balance and of its Transactions, each once', async () => {
    await seedAccount(t.ctx, 'New');
    await seedGap();
    await seedLifePolicy(t.ctx, 'Helvetia', false, [['2024-01-01', 100_000]]);

    expect((await reasonsOf('liquidAssetCoverage')).toSorted()).toEqual([
      'Helvetia was last valued 1 Jan 2024, more than 15 months ago.',
      'New has no Import yet.',
      'UBS has a Gap: no Import covers 1 Feb – 20 Feb 2025.',
    ]);
  });
});
