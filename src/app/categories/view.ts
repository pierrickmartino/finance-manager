import type { Formatter } from '@/lib/format';
import type {
  Category,
  CategoryGroup,
  CategoryGroupType,
  CategoryTotalInterval,
} from '@/server/services/categories';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { PayeeSparklineInterval } from '@/app/payees/payee-sparkline';
import { upward } from './stacked-bars';

/** The order the group list sections the types in. */
export const TYPE_ORDER: readonly CategoryGroupType[] = ['income', 'expense', 'capital'];

export interface TypeSection {
  type: CategoryGroupType;
  groups: CategoryGroup[];
}

/** The group shown in the detail pane: the one the URL names, else the first. */
export function selectGroup(
  groups: CategoryGroup[],
  groupId: string | undefined,
): CategoryGroup | undefined {
  return groups.find((group) => group.id === groupId) ?? groups[0];
}

/** Groups sectioned by type, each section keeping the groups' order; empty sections left out. */
export function groupsByType(groups: CategoryGroup[]): TypeSection[] {
  return TYPE_ORDER.map((type) => ({
    type,
    groups: groups.filter((group) => group.type === type),
  })).filter((section) => section.groups.length > 0);
}

/** A Category's share bar width: its share of the largest Category total in the group. */
export function usagePercent(count: number, max: number): number {
  return max > 0 ? (count / max) * 100 : 0;
}

/** The Category of `group` the URL narrows the pane to; none when it names none of its own. */
export function selectCategory(
  group: CategoryGroup,
  categoryId: string | undefined,
): Category | undefined {
  return group.categories.find((category) => category.id === categoryId);
}

/** What the page shows for a group or Category with nothing in the Period. */
export const NO_CATEGORY_TOTAL = '—';

/** A Category total (GLOSSARY) in CHF, signed as booked, or a dash when nothing was booked. */
export function categoryTotalText(totalMinor: number | null, fmt: Formatter): string {
  return totalMinor === null
    ? NO_CATEGORY_TOTAL
    : fmt.amount(totalMinor, { currency: BASE_CURRENCY });
}

/**
 * A group's Intervals for its sparkline, which draws money out up (`PayeeSparklineMark`): an
 * Income group is turned over, so its money in rises, as its bars do.
 */
export function sparklineIntervals(
  type: CategoryGroupType,
  intervals: readonly CategoryTotalInterval[],
): PayeeSparklineInterval[] {
  return intervals.map(({ valueMinor, isPartial, isToDate }) => ({
    valueMinor: -upward(type, valueMinor),
    isPartial,
    isToDate,
  }));
}
