/**
 * Where the Tax file counts an amount: its section, and the Tax group, Category, Mortgage or Holder
 * whose total it is part of. The totals, their Drill-downs and the CSV all read this one answer.
 */

import type { Account } from '../accounts';
import type { NativeTaxAmount, TaxAmount } from './amounts';
import type { MortgageWithTranches } from './mortgage-interest';
import type { CategoryMark } from './tax-groups';

/** What amounts can be counted in, each in the order it is listed in. */
export interface CountingNames {
  categories: readonly CategoryMark[];
  accounts: readonly Account[];
  mortgages: readonly MortgageWithTranches[];
}

/** The amounts of each total, by the id of what it is of, in the order they were read. */
type AmountsBy<Id> = ReadonlyMap<Id, readonly TaxAmount[]>;

/** Every amount counted in the year, under each total of the Tax file that counts it. */
export interface CountedAmounts {
  /** Null for those whose Category has no Tax group. */
  byTaxGroup: AmountsBy<string | null>;
  /** The same amounts, by Category. */
  byCategory: AmountsBy<string | null>;
  byMortgage: AmountsBy<string | undefined>;
  /** The Mortgage interest again, by the Tax group its Category bears, which leaves it out. */
  interestByTaxGroup: AmountsBy<string | null>;
  /** The 3a contributions; null for those into a 3a Account with no Holder. */
  byHolder: AmountsBy<string | null>;
}

/** An Expense amount naming a Tranche is Mortgage interest, by the Mortgages' own definition. */
const isMortgageInterest = ({ categoryType, trancheId }: NativeTaxAmount): boolean =>
  categoryType === 'expense' && trancheId !== null;

/**
 * Puts each amount in its place. Mortgage interest is in no Tax group, whatever its Category's mark;
 * a 3a contribution is a Transfer side, so it has no Category and never meets the others.
 */
export function countAmounts(
  { categorised, contributions }: Record<'categorised' | 'contributions', readonly TaxAmount[]>,
  { categories, accounts, mortgages }: CountingNames,
): CountedAmounts {
  const taxGroups = new Map(categories.map(({ id, taxGroupId }) => [id, taxGroupId]));
  const holders = new Map(accounts.map(({ id, holderId }) => [id, holderId]));
  const mortgageOfTranche = new Map(
    mortgages.flatMap(({ id, trancheIds }) => trancheIds.map((trancheId) => [trancheId, id])),
  );
  const taxGroupOf = ({ categoryId }: TaxAmount) => taxGroups.get(categoryId ?? '') ?? null;
  const interest = categorised.filter(isMortgageInterest);
  const underCategories = categorised.filter((amount) => !isMortgageInterest(amount));
  return {
    byTaxGroup: Map.groupBy(underCategories, taxGroupOf),
    byCategory: Map.groupBy(underCategories, ({ categoryId }) => categoryId),
    byMortgage: Map.groupBy(interest, ({ trancheId }) => mortgageOfTranche.get(trancheId ?? '')),
    interestByTaxGroup: Map.groupBy(interest, taxGroupOf),
    byHolder: Map.groupBy(contributions, ({ accountId }) => holders.get(accountId) ?? null),
  };
}
