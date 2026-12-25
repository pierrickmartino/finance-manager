import type { ServiceContext } from '../context';
import { sumInChf, type TaxAmount } from './amounts';
import { listCategoryMarks, listTaxGroups, type TaxGroup } from './tax-groups';

/** A Tax group and what its Categories add up to in the Tax year. */
export interface TaxGroupTotal extends TaxGroup {
  /** CHF minor units, signed as booked: a cost is negative, and a refund reduces it. */
  chfMinor: number;
  /** Amounts left out of `chfMinor`, having no FX rate yet. */
  unconvertedCount: number;
}

/** Every Tax group by name, with the total of the amounts under the Categories marked with it. */
export async function readTaxGroupTotals(
  ctx: ServiceContext,
  amounts: readonly TaxAmount[],
): Promise<TaxGroupTotal[]> {
  const [groups, categories] = await Promise.all([listTaxGroups(ctx), listCategoryMarks(ctx)]);
  const taxGroupOf = new Map(categories.map(({ id, taxGroupId }) => [id, taxGroupId]));
  const byTaxGroup = Map.groupBy(amounts, ({ categoryId }) =>
    categoryId === null ? null : taxGroupOf.get(categoryId),
  );
  return groups.map((group) => ({ ...group, ...sumInChf(byTaxGroup.get(group.id) ?? []) }));
}
