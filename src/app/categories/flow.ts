import type {
  CategoryGroup,
  CategoryGroupTotal,
  CategoryGroupType,
  CategoryTotal,
} from '@/server/services/categories';
import { seriesColor, upward } from '@/lib/reporting/stacked-bars';

/**
 * The Categories page's flow (docs/design-system/pages.md, "Categories"): the Period's money in,
 * by Category, running through one bar to the groups the money went to, each unfolding into its
 * Categories. A node stands on the side its net falls on, so a group refunded more than it spent is
 * money in, and what is left over is always money in less money out. Vertical positions are in
 * pixels; amounts in CHF minor units, positive on both sides.
 */

/** The height both sides share: what the larger of money in and money out is drawn as. */
export const PLOT_HEIGHT = 320;
/** The least height a node takes, whatever its amount: its name and its amount on two lines. */
export const MIN_SLOT = 40;
/** A touch target's height (ADR-0034), which a node takes on a narrow flow. */
const NARROW_SLOT = 46;
/** The gap under a node taller than its words. */
const NODE_GAP = 8;
/** The thinnest a node is drawn, so a small amount still shows. */
const MIN_THICKNESS = 1.5;

export interface FlowNode {
  id: string;
  name: string;
  /** The group it opens; itself, for a group. */
  groupId: string;
  /** The Category it narrows the page to; absent for a group. */
  categoryId?: string;
  /** Its net on its side: always positive. */
  valueMinor: number;
  color: string;
  /** A group's Categories running its way, largest first; none for a Category. */
  parts: FlowNode[];
}

/** A group the flow names without drawing it. */
export interface FlowGroupName {
  id: string;
  name: string;
}

export interface CategoryFlow {
  /** Money in, largest first: the Income Categories, and any other group refunded more than spent. */
  sources: FlowNode[];
  /** Money out, largest first: the Expense and Capital groups, and any Income Category paid back. */
  targets: FlowNode[];
  inMinor: number;
  outMinor: number;
  /** Money in less money out. */
  netMinor: number;
  /** Every Income group: its Categories are drawn, not itself. */
  incomeGroups: FlowGroupName[];
  /** The other groups with nothing to draw: nothing booked in the Period, or a net of zero. */
  undrawn: FlowGroupName[];
}

const totalOf = (nodes: readonly FlowNode[]) =>
  nodes.reduce((sum, node) => sum + node.valueMinor, 0);

const largestFirst = (nodes: readonly FlowNode[]) =>
  nodes.filter((node) => node.valueMinor > 0).toSorted((a, b) => b.valueMinor - a.valueMinor);

const nameOf = ({ id, name }: CategoryGroup): FlowGroupName => ({ id, name });

/** The flow of these groups' totals over the page's Period. */
export function categoryFlow(
  groups: readonly CategoryGroup[],
  groupTotals: ReadonlyMap<string, CategoryGroupTotal>,
  categoryTotals: ReadonlyMap<string, CategoryTotal>,
): CategoryFlow {
  const income = groups.filter((group) => group.type === 'income');
  const others = groups.filter((group) => group.type !== 'income');

  /** A group's Categories, each net read in the direction of `type`, in their chart's colours. */
  const categoriesOf = (group: CategoryGroup, type: CategoryGroupType): FlowNode[] =>
    group.categories.map((category, index) => ({
      id: category.id,
      name: category.name,
      groupId: group.id,
      categoryId: category.id,
      valueMinor: upward(type, categoryTotals.get(category.id)?.totalMinor ?? 0),
      color: type === 'income' ? 'var(--color-ink-soft)' : seriesColor(index),
      parts: [],
    }));
  const incomeNodes = (type: CategoryGroupType) =>
    income.flatMap((group) => categoriesOf(group, type));
  const groupNodes = (type: CategoryGroupType): FlowNode[] =>
    others.map((group, index) => ({
      id: group.id,
      name: group.name,
      groupId: group.id,
      valueMinor: upward(type, groupTotals.get(group.id)?.totalMinor ?? 0),
      color: seriesColor(index),
      parts: type === 'income' ? [] : largestFirst(categoriesOf(group, type)),
    }));

  const sources = largestFirst([...incomeNodes('income'), ...groupNodes('income')]);
  const targets = largestFirst([...groupNodes('expense'), ...incomeNodes('expense')]);
  const inMinor = totalOf(sources);
  const outMinor = totalOf(targets);
  return {
    sources,
    targets,
    inMinor,
    outMinor,
    netMinor: inMinor - outMinor,
    incomeGroups: income.map(nameOf),
    undrawn: others.filter((group) => !groupTotals.get(group.id)?.totalMinor).map(nameOf),
  };
}

export interface PlacedNode {
  kind: 'node' | 'left-over' | 'shortfall';
  /** The node drawn; absent for what is left over and for the shortfall. */
  node?: FlowNode;
  valueMinor: number;
  top: number;
  height: number;
  /** Where its ribbon meets the bar on its other end: the middle one, or the open group's. */
  fromTop: number;
  fromHeight: number;
}

export interface FlowLayout {
  height: number;
  /** The middle bar all the money runs through. */
  bar: { top: number; height: number };
  sources: PlacedNode[];
  targets: PlacedNode[];
  /** The open group's Categories. */
  parts: PlacedNode[];
}

interface LayoutOptions {
  /** The group unfolded into its Categories. */
  openId?: string;
  /** Too narrow for three columns: an open group is drawn alone. */
  isNarrow?: boolean;
}

type Item = Pick<PlacedNode, 'kind' | 'node' | 'valueMinor'>;

interface Column {
  height: number;
  items: PlacedNode[];
}

const nodeItem = (node: FlowNode): Item => ({ kind: 'node', node, valueMinor: node.valueMinor });

/** Items down a column from 0, each with room for its words, their ribbons starting from 0 too. */
function stack(items: readonly Item[], scale: number, minSlot: number): Column {
  return items.reduce<Column & { from: number }>(
    (column, item) => {
      const height = Math.max(MIN_THICKNESS, item.valueMinor * scale);
      const slot = Math.max(minSlot, height + NODE_GAP);
      const placed = {
        ...item,
        height,
        top: column.height + (slot - height) / 2,
        fromTop: column.from,
        fromHeight: item.valueMinor * scale,
      };
      return {
        height: column.height + slot,
        items: [...column.items, placed],
        from: column.from + placed.fromHeight,
      };
    },
    { height: 0, items: [], from: 0 },
  );
}

/** A column moved to its place, its ribbons to theirs. */
const movedBy = (column: Column, by: number, fromBy: number, fromScale = 1): PlacedNode[] =>
  column.items.map((item) => ({
    ...item,
    top: item.top + by,
    fromTop: item.fromTop * fromScale + fromBy,
    fromHeight: item.fromHeight * fromScale,
  }));

/** Where everything is drawn, with one group unfolded or none. */
export function layoutFlow(
  flow: CategoryFlow,
  { openId, isNarrow = false }: LayoutOptions,
): FlowLayout {
  const largest = Math.max(flow.inMinor, flow.outMinor);
  if (largest === 0) {
    return { height: 0, bar: { top: 0, height: 0 }, sources: [], targets: [], parts: [] };
  }
  const { netMinor } = flow;
  const scale = PLOT_HEIGHT / largest;
  const minSlot = isNarrow ? NARROW_SLOT : MIN_SLOT;
  const shortfall: Item[] = netMinor < 0 ? [{ kind: 'shortfall', valueMinor: -netMinor }] : [];
  const leftOver: Item[] = netMinor > 0 ? [{ kind: 'left-over', valueMinor: netMinor }] : [];
  const sources = stack([...flow.sources.map(nodeItem), ...shortfall], scale, minSlot);
  const targets = stack([...flow.targets.map(nodeItem), ...leftOver], scale, minSlot);
  const openNode = flow.targets.find((node) => node.id === openId && node.parts.length > 0);
  const parts = stack((openNode?.parts ?? []).map(nodeItem), scale, minSlot);

  const isAlone = isNarrow && openNode !== undefined;
  const height = isAlone
    ? Math.max(parts.height, openNode.valueMinor * scale)
    : Math.max(PLOT_HEIGHT, sources.height, targets.height, parts.height);
  const barTop = (height - PLOT_HEIGHT) / 2;
  const centred = movedBy(targets, (height - targets.height) / 2, barTop);
  const placedTargets = isAlone
    ? centred.map((item) =>
        item.node === openNode ? { ...item, top: (height - item.height) / 2 } : item,
      )
    : centred;

  const open = placedTargets.find((item) => item.node && item.node === openNode);
  const wantedTop = open ? open.top + (open.height - parts.height) / 2 : 0;
  const partsTop = Math.min(Math.max(0, wantedTop), height - parts.height);
  // A refund inside the group makes its other Categories outgrow it: their ribbons then leave it
  // thinner than they arrive.
  const partsScale = open ? open.height / (totalOf(open.node!.parts) * scale) : 1;
  return {
    height,
    bar: { top: barTop, height: PLOT_HEIGHT },
    sources: movedBy(sources, (height - sources.height) / 2, barTop),
    targets: placedTargets,
    parts: movedBy(parts, partsTop, open?.top ?? 0, partsScale),
  };
}

interface RibbonEnd {
  /** Across the flow, in % of its width. */
  x: number;
  top: number;
  height: number;
}

/** A ribbon between two ends, as an SVG path; its shape never changes, so it can be animated. */
export function ribbonPath(from: RibbonEnd, to: RibbonEnd): string {
  const middle = (from.x + to.x) / 2;
  return [
    `M ${from.x} ${from.top}`,
    `C ${middle} ${from.top} ${middle} ${to.top} ${to.x} ${to.top}`,
    `L ${to.x} ${to.top + to.height}`,
    `C ${middle} ${to.top + to.height} ${middle} ${from.top + from.height} ${from.x} ${from.top + from.height}`,
    'Z',
  ].join(' ');
}
