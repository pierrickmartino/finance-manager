import { listAccounts } from '../accounts';
import type { ServiceContext } from '../context';
import { sumInChf, type TaxAmount } from './amounts';
import { breakDown, type TaxCategoryTotal, type TaxTotal } from './breakdown';
import { listCategoryMarks, listTaxGroups, type TaxGroup } from './tax-groups';

/** A Tax group, what its Categories add up to in the Tax year, and those Categories. */
export interface TaxGroupTotal extends TaxGroup, TaxTotal {
  /** Its Categories with amounts in the year. */
  categories: TaxCategoryTotal[];
}

/** What the amounts with a Category add up to, under a Tax group or without one. */
export interface TaxGroupTotals {
  /** Every Tax group, by name, also one with nothing in the year. */
  taxGroups: TaxGroupTotal[];
  /** The Categories with amounts in the year and no Tax group: maybe a forgotten one. */
  ungroupedCategories: TaxCategoryTotal[];
}

/** Totals the amounts under each Tax group and each Category with none, broken down. */
export async function readTaxGroupTotals(
  ctx: ServiceContext,
  amounts: readonly TaxAmount[],
): Promise<TaxGroupTotals> {
  const [groups, categories, accounts] = await Promise.all([
    listTaxGroups(ctx),
    listCategoryMarks(ctx),
    listAccounts(ctx),
  ]);
  const taxGroupOf = new Map(categories.map(({ id, taxGroupId }) => [id, taxGroupId]));
  const byTaxGroup = Map.groupBy(amounts, ({ categoryId }) =>
    categoryId === null ? undefined : taxGroupOf.get(categoryId),
  );
  const amountsUnder = (taxGroupId: string | null) => byTaxGroup.get(taxGroupId) ?? [];
  return {
    taxGroups: groups.map((group) => ({
      ...group,
      ...sumInChf(amountsUnder(group.id)),
      categories: breakDown(amountsUnder(group.id), { categories, accounts }),
    })),
    ungroupedCategories: breakDown(amountsUnder(null), { categories, accounts }),
  };
}
