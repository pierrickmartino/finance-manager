import { describe, expect, test } from 'vitest';
import type {
  CategoryGroup,
  CategoryGroupTotal,
  CategoryGroupType,
  CategoryTotal,
} from '@/server/services/categories';
import { categoryFlow, layoutFlow, MIN_SLOT, PLOT_HEIGHT, type CategoryFlow } from './flow';

type Booked = Record<string, number | null>;

/** A group with these Categories' totals, signed as booked, and its own: their sum. */
function group(name: string, type: CategoryGroupType, booked: Booked) {
  return { name, type, booked };
}

function flowOf(...specs: ReturnType<typeof group>[]): CategoryFlow {
  const groups: CategoryGroup[] = specs.map(({ name, type, booked }, sort) => ({
    id: name,
    name,
    type,
    sort,
    categories: Object.keys(booked).map((category, index) => ({
      id: category,
      groupId: name,
      groupName: name,
      groupType: type,
      name: category,
      sort: index,
      taxGroupId: null,
      transactionCount: 1,
    })),
  }));
  const total = (totalMinor: number | null) => ({
    totalMinor,
    intervals: [],
    bookedKeys: [],
    transactionCount: 1,
  });
  const byCategory = new Map<string, CategoryTotal>(
    specs.flatMap(({ booked }) =>
      Object.entries(booked).map(([id, value]) => [id, { categoryId: id, ...total(value) }]),
    ),
  );
  const byGroup = new Map<string, CategoryGroupTotal>(
    specs.map(({ name, booked }) => {
      const values = Object.values(booked).filter((value) => value !== null);
      const sum = values.length > 0 ? values.reduce((a, b) => a + b, 0) : null;
      return [name, { groupId: name, ...total(sum) }];
    }),
  );
  return categoryFlow(groups, byGroup, byCategory);
}

const names = (nodes: readonly { name: string }[]) => nodes.map((node) => node.name);

const household = () =>
  flowOf(
    group('Income', 'income', { Bonus: 1000, Salary: 9000 }),
    group('Food', 'expense', { Groceries: -1500, Restaurants: -500 }),
    group('Housing', 'expense', { Rent: -4000 }),
    group('Capital', 'capital', { Pension: -1000 }),
  );

describe('categoryFlow', () => {
  test('runs from the Income Categories to the other groups, largest first', () => {
    const flow = household();

    expect(names(flow.sources)).toEqual(['Salary', 'Bonus']);
    expect(names(flow.targets)).toEqual(['Housing', 'Food', 'Capital']);
    expect(flow).toMatchObject({ inMinor: 10000, outMinor: 7000, netMinor: 3000 });
  });

  test("holds each group's Categories as its parts, largest first", () => {
    const food = household().targets.find((node) => node.name === 'Food')!;

    expect(food.parts.map((part) => [part.name, part.valueMinor])).toEqual([
      ['Groceries', 1500],
      ['Restaurants', 500],
    ]);
  });

  test("gives a part the colour its Category has in the group's own chart", () => {
    const flow = flowOf(group('Food', 'expense', { Restaurants: -500, Groceries: -1500 }));
    const [largest, smallest] = flow.targets[0]!.parts;

    // Restaurants comes first in the group, so it holds the first hue, though it is the smaller.
    expect(smallest!.color).toBe(flow.targets[0]!.color);
    expect(largest!.color).not.toBe(smallest!.color);
  });

  test('puts a group refunded more than it spent among the money in', () => {
    const flow = flowOf(
      group('Income', 'income', { Salary: 1000 }),
      group('Health', 'expense', { Medical: 200 }),
      group('Food', 'expense', { Groceries: -300 }),
    );

    expect(names(flow.sources)).toEqual(['Salary', 'Health']);
    expect(names(flow.targets)).toEqual(['Food']);
    expect(flow.netMinor).toBe(900);
  });

  test('puts an Income Category paid back among the money out, without parts', () => {
    const flow = flowOf(group('Income', 'income', { Salary: 1000, Bonus: -200 }));

    expect(flow.targets).toEqual([
      expect.objectContaining({ name: 'Bonus', groupId: 'Income', categoryId: 'Bonus', parts: [] }),
    ]);
    expect(flow.netMinor).toBe(800);
  });

  test('names the groups it cannot draw, and every Income group', () => {
    const flow = flowOf(
      group('Income', 'income', { Salary: 1000 }),
      group('Side income', 'income', {}),
      group('Travel', 'expense', { Flights: null }),
      group('Netted', 'expense', { A: -100, B: 100 }),
    );

    expect(names(flow.incomeGroups)).toEqual(['Income', 'Side income']);
    expect(names(flow.undrawn)).toEqual(['Travel', 'Netted']);
  });
});

describe('layoutFlow', () => {
  const bottom = (item: { top: number; height: number }) => item.top + item.height;

  test('ends the money out with what is left over, so both sides are as tall', () => {
    const layout = layoutFlow(household(), {});
    const height = (items: readonly { height: number }[]) =>
      items.reduce((sum, item) => sum + item.height, 0);

    expect(layout.targets.at(-1)).toMatchObject({ kind: 'left-over', valueMinor: 3000 });
    expect(height(layout.targets)).toBeCloseTo(PLOT_HEIGHT);
    expect(height(layout.sources)).toBeCloseTo(PLOT_HEIGHT);
  });

  test('ends the money in with the shortfall when more went out', () => {
    const layout = layoutFlow(
      flowOf(
        group('Income', 'income', { Salary: 1000 }),
        group('Housing', 'expense', { Rent: -1500 }),
      ),
      {},
    );

    expect(layout.sources.at(-1)).toMatchObject({ kind: 'shortfall', valueMinor: 500 });
    expect(layout.targets.map((item) => item.kind)).toEqual(['node']);
  });

  test('keeps room for the name of a node however small it is', () => {
    const specs = Array.from({ length: 12 }, (_, i) =>
      group(`Small ${i}`, 'expense', { [`Part ${i}`]: -1 }),
    );
    const { targets, height } = layoutFlow(
      flowOf(group('Housing', 'expense', { Rent: -1_000_000 }), ...specs),
      {},
    );

    const centers = targets.map((item) => item.top + item.height / 2);
    centers.slice(1).forEach((center, i) => {
      expect(center - centers[i]!).toBeGreaterThanOrEqual(MIN_SLOT - 0.01);
    });
    expect(bottom(targets.at(-1)!)).toBeLessThanOrEqual(height);
  });

  test("unfolds the open group beside it, its ribbons filling the group's own height", () => {
    const layout = layoutFlow(household(), { openId: 'Food' });
    const food = layout.targets.find((item) => item.node?.id === 'Food')!;

    expect(names(layout.parts.map((part) => part.node!))).toEqual(['Groceries', 'Restaurants']);
    expect(layout.parts[0]!.fromTop).toBeCloseTo(food.top);
    const last = layout.parts.at(-1)!;
    expect(last.fromTop + last.fromHeight).toBeCloseTo(bottom(food));
    expect(layout.parts[0]!.top).toBeGreaterThanOrEqual(0);
    expect(bottom(last)).toBeLessThanOrEqual(layout.height);
  });

  test("still fits a group's ribbons in its height when a refund makes them outgrow it", () => {
    const layout = layoutFlow(
      flowOf(group('Food', 'expense', { Groceries: -1500, Restaurants: -500, Refunds: 1000 })),
      { openId: 'Food' },
    );
    const last = layout.parts.at(-1)!;

    expect(names(layout.parts.map((part) => part.node!))).toEqual(['Groceries', 'Restaurants']);
    expect(last.fromTop + last.fromHeight).toBeCloseTo(bottom(layout.targets[0]!));
  });

  test('is only as tall as the unfolded group when narrow', () => {
    const wide = layoutFlow(household(), { openId: 'Food' });
    const narrow = layoutFlow(household(), { openId: 'Food', isNarrow: true });

    expect(narrow.height).toBeLessThan(wide.height);
    expect(bottom(narrow.parts.at(-1)!)).toBeLessThanOrEqual(narrow.height);
  });

  test('unfolds nothing for a group that is not drawn', () => {
    expect(layoutFlow(household(), { openId: 'elsewhere' }).parts).toEqual([]);
  });

  test('draws nothing when nothing was booked', () => {
    const layout = layoutFlow(flowOf(group('Travel', 'expense', { Flights: null })), {});

    expect(layout).toMatchObject({ sources: [], targets: [], parts: [], height: 0 });
  });
});
