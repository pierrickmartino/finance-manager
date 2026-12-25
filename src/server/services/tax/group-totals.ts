import type { ServiceContext } from '../context';
import { sumInChf, type TaxTotal } from './amounts';
import { breakDown, type TaxCategoryTotal } from './breakdown';
import { listTaxGroups, type TaxGroup } from './tax-groups';
import type { TaxYearAmounts } from './year-amounts';

/** A Tax group, what its Categories add up to in the Tax year, and those Categories. */
export interface TaxGroupTotal extends TaxGroup, TaxTotal {
  /** Its Categories with amounts in the year. */
  categories: TaxCategoryTotal[];
  /** The Mortgage interest under its Categories, in none of its totals; null when it has none. */
  mortgageInterestLeftOut: TaxTotal | null;
}

/** What the amounts with a Category add up to, under a Tax group or without one. */
export interface TaxGroupTotals {
  /** Every Tax group, by name, also one with nothing in the year. */
  taxGroups: TaxGroupTotal[];
  /** The Categories with amounts in the year and no Tax group: maybe a forgotten one. */
  ungroupedCategories: TaxCategoryTotal[];
}

/**
 * Totals the amounts under each Tax group and each Category with none, broken down. The Mortgage
 * interest is listed apart: a Tax group only says how much of it bears its mark.
 */
export async function readTaxGroupTotals(
  ctx: ServiceContext,
  { names, counted }: TaxYearAmounts,
): Promise<TaxGroupTotals> {
  const groups = await listTaxGroups(ctx);
  const amountsUnder = (taxGroupId: string | null) => counted.byTaxGroup.get(taxGroupId) ?? [];
  return {
    taxGroups: groups.map((group) => {
      const interest = counted.interestByTaxGroup.get(group.id);
      return {
        ...group,
        ...sumInChf(amountsUnder(group.id)),
        categories: breakDown(amountsUnder(group.id), names),
        mortgageInterestLeftOut: interest ? sumInChf(interest) : null,
      };
    }),
    ungroupedCategories: breakDown(amountsUnder(null), names),
  };
}
