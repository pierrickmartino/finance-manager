import type { CategoryGroupType } from '@/server/services/categories';

/*
 * PROTOTYPE, throwaway: not for main. Question: what should /categories look like if it is led by
 * motion and a single strong picture instead of master / detail?
 *
 * Three variants on the existing route, switched by `?variant=` and a floating bar (dev only):
 * - A Flow: money in runs to the groups; a group unfolds into its Categories.
 * - B Playback: a playhead over the Intervals; the ranking reorders as it moves.
 * - C Zoom: a map sized by amount; a tile grows to fill it, down to its Transactions.
 * Read-only: "Manage" leads back to today's page, which holds the edits.
 */

export const VARIANTS = [
  { key: 'current', name: "today's page" },
  { key: 'A', name: 'Flow' },
  { key: 'B', name: 'Playback' },
  { key: 'C', name: 'Zoom' },
] as const;
export type VariantKey = Exclude<(typeof VARIANTS)[number]['key'], 'current'>;

export interface ProtoInterval {
  key: string;
  /** "Mar 2026", "Dec 2026 to date". */
  name: string;
  from: string;
  to: string;
  isPartial: boolean;
  /** In the type's own direction: money out is positive for Expense and Capital. */
  value: number;
}

export interface ProtoTransaction {
  id: string;
  date: string;
  description: string;
  account: string;
  amountMinor: number;
  currency: string;
}

export interface ProtoNode {
  id: string;
  name: string;
  /** In the type's own direction; 0 when nothing was booked. */
  total: number;
  count: number;
  color: string;
  intervals: ProtoInterval[];
}

export interface ProtoCategory extends ProtoNode {
  groupId: string;
  groupName: string;
  recent: ProtoTransaction[];
}

export interface ProtoGroup extends ProtoNode {
  type: CategoryGroupType;
  categories: ProtoCategory[];
}

export interface VariantProps {
  groups: ProtoGroup[];
  periodLabel: string;
}

export const SPRING = { type: 'spring', stiffness: 210, damping: 30 } as const;

export const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

export const bySize = <T extends ProtoNode>(nodes: readonly T[]): T[] =>
  nodes.filter((node) => node.total > 0).toSorted((a, b) => b.total - a.total);

/** The mean of the complete Intervals, or null when there is none. */
export function averageOf(node: ProtoNode): number | null {
  const complete = node.intervals.filter((interval) => !interval.isPartial);
  return complete.length > 0
    ? Math.round(sum(complete.map((interval) => interval.value)) / complete.length)
    : null;
}
