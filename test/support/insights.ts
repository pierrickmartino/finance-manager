import { afterEach, beforeEach, vi } from 'vitest';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import type { FinancialInsight } from '@/lib/financial-health/insight';
import type { Account } from '@/server/services/accounts';
import { createCategory, createCategoryGroup } from '@/server/services/categories';
import type { ServiceContext } from '@/server/services/context';
import { addTranche } from '@/server/services/mortgages';
import { createRealEstate, recordValuation } from '@/server/services/real-estate';
import { fixToday, seedClassified } from './analytics';
import { seedOwingMortgage } from './mortgages';
import { openTestAccount } from './tax';

/**
 * The household Financial health's rules are read on, and what they found. Today is 20 May 2025:
 * Last 90 days starts on 20 February, its Comparison period on 22 November 2024.
 */

export type CategoryName =
  'salary' | 'rent' | 'groceries' | 'restaurants' | 'travel' | 'tax' | 'interest' | 'gift';
export type Row = readonly [
  bookingDate: string,
  category: CategoryName | null,
  amountMinor: number,
];

export const BEFORE = '2024-11-22';
export const NOW = '2025-03-25';
/** The Transactions reach back to the Comparison period, with nothing in it to compare. */
export const SINCE_BEFORE: Row = [BEFORE, null, -1];
/** The first day of the 12 months before the last 12: what both a year and FH-014 reach back to. */
export const TWO_YEARS_AGO: Row = ['2023-05-21', null, -1];

export interface InsightHousehold {
  seed: (rows: readonly Row[]) => Promise<string[]>;
  /** A Mortgage of CHF 800'000.00, 300'000.00 of it in SARON, on a Real Estate; a Tranche of it. */
  seedHome: () => Promise<string>;
  /** CHF 12'000.00 of its interest, within every stretch. */
  seedInterest: (trancheId: string) => Promise<string[]>;
}

const HOME = { owedMinor: 80_000_000, saronMinor: 30_000_000, valueMinor: 160_000_000 };

/** One current Account at zero and its Categories before each test, on the fixed today. */
export function setupInsightHousehold(t: { ctx: ServiceContext }): InsightHousehold {
  let account: Account;
  let categoryIds: Record<CategoryName, string>;

  beforeEach(async () => {
    fixToday('2025-05-20');
    account = await openTestAccount(t.ctx, 'UBS');
    const { id: pay } = await createCategoryGroup(t.ctx, { name: 'Pay', type: 'income' });
    const { id: living } = await createCategoryGroup(t.ctx, { name: 'Living', type: 'expense' });
    const { id: capital } = await createCategoryGroup(t.ctx, { name: 'Wealth', type: 'capital' });
    const category = async (groupId: string, name: string) =>
      (await createCategory(t.ctx, { groupId, name })).id;
    categoryIds = {
      salary: await category(pay, 'Salary'),
      rent: await category(pay, 'Rent received'),
      groceries: await category(living, 'Groceries'),
      restaurants: await category(living, 'Restaurants'),
      travel: await category(living, 'Travel'),
      tax: await category(living, 'Tax'),
      interest: await category(living, 'Mortgage interest'),
      gift: await category(capital, 'Gift'),
    };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  return {
    seed: (rows) =>
      seedClassified(
        t.ctx,
        account,
        rows
          .filter(([, , amountMinor]) => amountMinor !== 0)
          .map(([bookingDate, category, amountMinor]) => ({
            bookingDate,
            amountMinor,
            ...(category && { classify: { categoryId: categoryIds[category] } }),
          })),
      ),
    seedHome: async () => {
      const { id: realEstateId } = await createRealEstate(t.ctx, { name: 'Chalet' });
      await recordValuation(t.ctx, realEstateId, {
        date: '2024-06-01',
        amountMinor: HOME.valueMinor,
      });
      const { id, trancheId } = await seedOwingMortgage(t.ctx, {
        name: 'Home',
        owedMinor: HOME.owedMinor - HOME.saronMinor,
        realEstateId,
      });
      const loan = await openTestAccount(t.ctx, 'SARON loan', {
        kind: 'loan',
        openingBalanceMinor: -HOME.saronMinor,
        openingDate: '2023-01-01',
      });
      await addTranche(t.ctx, id, {
        accountId: loan.id,
        rateType: 'saron',
        rateBasisPoints: 110,
        startDate: '2023-01-01',
        maturityDate: null,
        amountBorrowedMinor: HOME.saronMinor,
      });
      return trancheId;
    },
    seedInterest: (trancheId) =>
      seedClassified(t.ctx, account, [
        {
          bookingDate: NOW,
          amountMinor: -1_200_000,
          classify: { categoryId: categoryIds.interest, trancheId },
        },
      ]),
  };
}

/** The rules that stand on their own, in order, each with those told inside it. */
export const rulesOf = ({ insights }: FinancialHealth): string[] =>
  insights.map(({ rule, causes }) =>
    causes.length === 0 ? rule : `${rule} (${causes.map((cause) => cause.rule).join(', ')})`,
  );

/** Every rule that fired, on its own or told inside another. */
export const firedIn = ({ insights }: FinancialHealth): string[] =>
  insights.flatMap(({ rule, causes }) => [rule, ...causes.map((cause) => cause.rule)]);

export const insightOf = ({ insights }: FinancialHealth, rule: string): FinancialInsight => {
  const found = insights
    .flatMap((insight) => [insight, ...insight.causes])
    .find((insight) => insight.rule === rule);
  if (!found) throw new Error(`No Financial insight "${rule}"`);
  return found;
};

export const reasonOf = ({ notChecked }: FinancialHealth, rule: string): string | undefined =>
  notChecked.find((unchecked) => unchecked.rule === rule)?.reason.text;
