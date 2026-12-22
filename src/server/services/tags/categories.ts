import type { ReportTable } from '../reporting';

/** One Category's part of a Tag total, in CHF minor units. */
export interface TagCategoryTotal {
  /** Null for Unclassified: the cell its Drill-down names. */
  categoryId: string | null;
  /** Its full name ("Home › Works"), or "Unclassified". */
  label: string;
  /** Its net: negative for money out, positive when its refunds exceed its costs. */
  totalMinor: number;
}

/**
 * The Categories of a Tag's report by Category, from most money out to most money in, then
 * Unclassified whatever its net. They add up to the Tag total.
 */
export function rankTagCategories({ rows, rowTotals }: ReportTable): TagCategoryTotal[] {
  const totals = rows.map(({ key, label }, index) => ({
    categoryId: key,
    label,
    totalMinor: rowTotals[index] ?? 0,
  }));
  const isUnclassified = (total: TagCategoryTotal) => total.categoryId === null;
  return [
    ...totals.filter((total) => !isUnclassified(total)).sort((a, b) => a.totalMinor - b.totalMinor),
    ...totals.filter(isUnclassified),
  ];
}
