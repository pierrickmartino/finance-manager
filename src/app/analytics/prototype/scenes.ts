import type { ProtoData } from './data';
import { heightIn } from './parts';

/**
 * PROTOTYPE, throwaway. Variant C's five drawings, as blocks in a 100 × 100 box. A block keeps its
 * key wherever it stands for the same thing (a Category inside Expense, then on its own; an
 * interval's Net worth, then its Profit), so it travels between drawings instead of being redrawn.
 */

export interface Block {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
  tone: string;
}

export interface Label {
  key: string;
  text: string;
  x: number;
  y: number;
  align: 'left' | 'center' | 'right';
  isQuiet?: boolean;
  /** `y` is the label's middle, not its top. */
  isCentred?: boolean;
}

export interface Scene {
  blocks: Block[];
  labels: Label[];
  /** The zero line's height; null where the drawing has none. */
  zero: number | null;
}

type Money = (minor: number) => string;

const TOP = 8;
const FOOT = 90;
const bare = (text: string) => text.replace('CHF ', '');
const CATEGORY_TONES = ['bg-ramp-2', 'bg-ramp-3', 'bg-ramp-4', 'bg-ramp-5'];
const categoryTone = (category: ProtoData['categories'][number], i: number) =>
  category.isUnclassified ? 'bg-warning' : (CATEGORY_TONES[Math.min(i, 3)] ?? 'bg-ramp-5');

/** Columns or steps on a shared value axis: where a value stands, inside the drawing's margins. */
function axisOf(values: readonly number[]) {
  const range = { low: Math.min(0, ...values), high: Math.max(1, ...values) };
  return (value: number) => TOP + (heightIn(range, value) / 100) * (FOOT - TOP);
}

function between(at: (value: number) => number, from: number, to: number) {
  const top = at(Math.max(from, to));
  return { y: top, height: Math.max(0.4, at(Math.min(from, to)) - top) };
}

function worthScene(data: ProtoData, money: Money): Scene {
  const values = [data.worthStart, ...data.worthEnds];
  const at = axisOf(values);
  const slot = 100 / values.length;
  const last = values.length - 1;
  return {
    zero: at(0),
    blocks: values.map((value, i) => ({
      key: i === 0 ? 'start' : `interval-${data.intervals[i - 1]?.key}`,
      x: i * slot + slot * 0.12,
      width: slot * 0.76,
      ...between(at, 0, value),
      tone: i === last ? 'bg-ramp-1' : 'bg-ramp-4',
    })),
    labels: [0, last].flatMap((i): Label[] => {
      const x = i === 0 ? 0 : 100;
      const align = i === 0 ? 'left' : 'right';
      return [
        { key: `v${i}`, text: bare(money(values[i] ?? 0)), x, y: at(values[i] ?? 0) - 6, align },
        { key: `l${i}`, text: i === 0 ? 'Start' : 'Today', x, y: 93, align, isQuiet: true },
      ];
    }),
  };
}

function bridgeScene(data: ProtoData, money: Money): Scene {
  const moves = data.rows
    .filter((row) => !['profit', 'netCashFlow', 'netWorthChange'].includes(row.id))
    .map((row) => ({ ...row, move: row.id === 'expense' ? -row.value : row.value }));
  const ends = moves.map(
    (_, i) => data.worthStart + moves.slice(0, i + 1).reduce((sum, { move }) => sum + move, 0),
  );
  const at = axisOf([data.worthStart, data.netWorth.value, ...ends]);
  const slot = 100 / (moves.length + 2);
  const place = (i: number) => ({ x: i * slot + slot * 0.1, width: slot * 0.8 });
  const spent = data.categories.filter((category) => !category.isUnclassified);
  const spentTotal = spent.reduce((sum, { total }) => sum + total, 0) || 1;
  const steps = moves.flatMap((row, i): Block[] => {
    const from = ends[i - 1] ?? data.worthStart;
    const to = ends[i] ?? 0;
    if (row.id !== 'expense') {
      return [
        {
          key: row.id,
          ...place(i + 1),
          ...between(at, from, to),
          tone: row.id === 'unclassified' ? 'bg-warning' : 'bg-ramp-2',
        },
      ];
    }
    // Expense is its Categories stacked: the same blocks the next drawing sets side by side.
    const whole = between(at, from, to);
    return spent.map((category, c) => {
      const before = spent.slice(0, c).reduce((sum, { total }) => sum + total, 0);
      return {
        key: category.key,
        ...place(i + 1),
        y: whole.y + (before / spentTotal) * whole.height,
        height: (category.total / spentTotal) * whole.height,
        tone: categoryTone(category, c),
      };
    });
  });
  const lastKey = `interval-${data.intervals.at(-1)?.key}`;
  const names = ['Start', ...moves.map(({ label }) => label), 'Today'];
  const amounts = [data.worthStart, ...moves.map(({ move }) => move), data.netWorth.value];
  const tops = [
    data.worthStart,
    ...ends.map((end, i) => Math.max(end, ends[i - 1] ?? data.worthStart)),
    data.netWorth.value,
  ];
  return {
    zero: at(0),
    blocks: [
      { key: 'start', ...place(0), ...between(at, 0, data.worthStart), tone: 'bg-ramp-4' },
      ...steps,
      {
        key: lastKey,
        ...place(moves.length + 1),
        ...between(at, 0, data.netWorth.value),
        tone: 'bg-ramp-1',
      },
    ],
    labels: names.flatMap((name, i): Label[] => {
      const x = (i + 0.5) * slot;
      return [
        {
          key: `v${i}`,
          text: bare(money(amounts[i] ?? 0)),
          x,
          y: at(tops[i] ?? 0) - 6,
          align: 'center',
        },
        { key: `l${i}`, text: name, x, y: 93, align: 'center', isQuiet: true },
      ];
    }),
  };
}

interface RankedItem {
  key: string;
  name: string;
  value: number;
  tone: string;
}

/** Rows from the largest down: name on the left, bar, amount at its end. */
function rankedScene(items: readonly RankedItem[], money: Money): Scene {
  const largest = Math.max(1, ...items.map(({ value }) => Math.abs(value)));
  const slot = Math.min(12, 92 / Math.max(1, items.length));
  const placed = items.map((item, i) => ({
    ...item,
    y: 4 + i * slot,
    width: Math.max(0.4, (Math.abs(item.value) / largest) * 56),
  }));
  return {
    zero: null,
    blocks: placed.map(({ key, y, width, tone }) => ({
      key,
      x: 28,
      y: y + slot * 0.18,
      width,
      height: slot * 0.64,
      tone,
    })),
    labels: placed.flatMap(({ key, name, value, y, width }): Label[] => [
      {
        key: `l${key}`,
        text: name,
        x: 26,
        y: y + slot / 2,
        isCentred: true,
        align: 'right',
        isQuiet: true,
      },
      {
        key: `v${key}`,
        text: bare(money(value)),
        x: 29.5 + width,
        y: y + slot / 2,
        isCentred: true,
        align: 'left',
      },
    ]),
  };
}

function intervalScene(data: ProtoData, money: Money): Scene {
  const points = data.rows.find((row) => row.id === 'profit')?.sparkline ?? [];
  const at = axisOf(points.map(({ value }) => value));
  const slot = 100 / Math.max(1, points.length);
  const complete = points.filter((point) => !point.isPartial).map(({ value }) => value);
  const named = new Set([Math.max(...complete), Math.min(...complete)]);
  return {
    zero: at(0),
    blocks: points.map((point, i) => ({
      key: `interval-${data.intervals[i]?.key}`,
      x: i * slot + slot * 0.12,
      width: slot * 0.76,
      ...between(at, 0, point.value),
      tone:
        point.value < 0
          ? point.isPartial
            ? 'bg-negative/50'
            : 'bg-negative'
          : named.has(point.value) && !point.isPartial
            ? 'bg-ramp-1'
            : point.isPartial
              ? 'bg-ramp-4/50'
              : 'bg-ramp-4',
    })),
    labels: points.flatMap((point, i): Label[] => {
      const x = (i + 0.5) * slot;
      const name: Label = {
        key: `l${i}`,
        text: data.intervals[i]?.short ?? '',
        x,
        y: 93,
        align: 'center',
        isQuiet: true,
      };
      if (point.isPartial || !named.has(point.value)) return [name];
      return [
        name,
        {
          key: `v${i}`,
          text: bare(money(point.value)),
          x,
          y: at(Math.max(0, point.value)) - 6,
          align: 'center',
        },
      ];
    }),
  };
}

export function scenesOf(data: ProtoData, money: Money): Scene[] {
  const categories = data.categories.map((category, i) => ({
    // Unclassified is the bridge's own step, so it is the same block there and here.
    key: category.isUnclassified ? 'unclassified' : category.key,
    name: category.name,
    value: category.total,
    tone: categoryTone(category, i),
  }));
  const { liquidAssets, locked, realEstate, debt } = data.balances;
  const held = [...liquidAssets.items, ...locked.items, ...realEstate.items, ...debt.items].map(
    (item) => ({
      key: `held-${item.key}`,
      name: item.name,
      value: item.value ?? 0,
      tone: (item.value ?? 0) < 0 ? 'bg-negative' : 'bg-ramp-3',
    }),
  );
  return [
    worthScene(data, money),
    bridgeScene(data, money),
    rankedScene(categories, money),
    intervalScene(data, money),
    rankedScene(held, money),
  ];
}
