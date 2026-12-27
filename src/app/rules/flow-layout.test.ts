import { describe, expect, test } from 'vitest';
import { layOutFlow, ribbonPath, type FlowRule } from './flow-layout';

const food = { id: 'c-food', name: 'Groceries', parent: 'Food' };
const fuel = { id: 'c-fuel', name: 'Fuel', parent: 'Transport' };

function rule(name: string, matchCount: number, category: typeof food | null): FlowRule {
  return {
    id: name,
    name,
    matchCount,
    conditions: [],
    actions: [],
    grouping: { payee: null, category },
  };
}

describe('layOutFlow', () => {
  test('puts the target with the most matches first, and the Rules that set none last', () => {
    const { targets } = layOutFlow(
      [rule('untargeted', 90, null), rule('a', 5, food), rule('b', 20, fuel)],
      'category',
    );

    expect(targets.map((target) => [target.group.name, target.matches])).toEqual([
      ['Fuel', 20],
      ['Groceries', 5],
      [null, 90],
    ]);
  });

  test('stacks the Rules without overlap, in run order within a target', () => {
    const { rules, height } = layOutFlow(
      [rule('a', 40, food), rule('b', 1, food), rule('c', 0, fuel)],
      'category',
    );

    expect(rules.map((placed) => placed.rule.id)).toEqual(['a', 'b', 'c']);
    rules.slice(1).forEach((placed, i) => {
      expect(placed.top).toBeGreaterThan(rules[i]!.top + rules[i]!.height);
    });
    const last = rules.at(-1)!;
    expect(height).toBe(last.top + last.height);
  });

  test('sizes ribbons by matches, and still draws a Rule that matches nothing', () => {
    const { rules } = layOutFlow(
      [rule('a', 100, food), rule('b', 50, food), rule('c', 0, food)],
      'category',
    );
    const [a, b, c] = rules.map((placed) => placed.ribbon);

    expect(b).toBe(a! / 2);
    expect(c).toBeGreaterThan(0);
    expect(c).toBeLessThan(b!);
  });

  test('stacks the ribbons end to end inside their target', () => {
    const { rules, targets } = layOutFlow([rule('a', 100, food), rule('b', 80, food)], 'category');
    const [a, b] = rules;
    const target = targets[0]!;

    expect(b!.targetTop).toBe(a!.targetTop + a!.ribbon);
    expect(a!.targetTop).toBeGreaterThanOrEqual(target.top);
    expect(b!.targetTop + b!.ribbon).toBeLessThanOrEqual(target.top + target.height);
  });

  test('is empty without Rules', () => {
    expect(layOutFlow([], 'category')).toEqual({ rules: [], targets: [], height: 0 });
  });

  test('gives every row the height asked for, to be touched', () => {
    const { rules, targets } = layOutFlow(
      [rule('a', 40, food), rule('b', 0, fuel)],
      'category',
      44,
    );
    expect([...rules, ...targets].every(({ height }) => height >= 44)).toBe(true);
  });
});

describe('ribbonPath', () => {
  test('runs from the middle of the Rule to its place in the target', () => {
    const { rules } = layOutFlow([rule('a', 0, food)], 'category');
    const placed = { ...rules[0]!, top: 10, height: 32, ribbon: 2, targetTop: 40 };

    expect(ribbonPath(placed)).toBe('M0 25 C50 25 50 40 100 40 L100 42 C50 42 50 27 0 27 Z');
  });
});
