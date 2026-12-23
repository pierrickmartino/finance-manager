import type { AveragedHeatmapRow, TreeHeatmap } from '@/lib/reporting/heatmap';

/** PROTOTYPE, throwaway: the page's own tree, flattened the one way the three variants read it. */

export interface Row extends AveragedHeatmapRow {
  name: string;
}

export interface Group extends Row {
  children: Row[];
}

export interface TypeGroups {
  label: string;
  isUnclassified: boolean;
  /** Largest total first. */
  groups: Group[];
}

const bySize = (a: Row, b: Row) => Math.abs(b.total ?? 0) - Math.abs(a.total ?? 0);

export function typesOf(map: TreeHeatmap): TypeGroups[] {
  const types = map.sections.map((section) => ({
    label: section.label,
    isUnclassified: false,
    groups: section.groups
      .map(({ subtotal, children }) => ({
        ...subtotal,
        name: subtotal.label,
        children: children.toSorted(bySize),
      }))
      .toSorted(bySize),
  }));
  if (!map.unclassified) return types;
  const groups = map.unclassified.rows.map((row) => ({ ...row, children: [] })).toSorted(bySize);
  return [...types, { label: map.unclassified.label, isUnclassified: true, groups }];
}

/** Spending first: what the page is mostly opened for. */
export const firstType = (types: readonly TypeGroups[]): string =>
  (types.find((type) => type.label === 'Expense') ?? types[0])?.label ?? '';

/** A type's Categories, each with its group's name; a group with none stands for itself. */
export const categoriesOf = (type: TypeGroups): (Row & { group: string })[] =>
  type.groups.flatMap((group) =>
    group.children.length === 0
      ? [{ ...group, group: type.label }]
      : group.children.map((child) => ({ ...child, group: group.name })),
  );

export const valueAt = (row: Row, column: number): number => row.cells[column]?.value ?? 0;

export const sumAt = (rows: readonly Row[], column: number): number =>
  rows.reduce((sum, row) => sum + valueAt(row, column), 0);

/** The largest cell by size, at least 1 so it can divide. */
export const largestOf = (rows: readonly Row[]): number =>
  Math.max(1, ...rows.flatMap((row) => row.cells.map((cell) => Math.abs(cell?.value ?? 0))));

/** The latest complete Interval, or the latest at all. */
export function latestComplete(columns: TreeHeatmap['columns']): number {
  const at = columns.findLastIndex((column) => !column.isPartial);
  return at === -1 ? columns.length - 1 : at;
}
