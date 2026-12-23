/** PROTOTYPE: throwaway, see README.md. Where each block of variant B stands. */
import type { Line, Part } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Sized {
  id: string;
  size: number;
}

export const HEAD = 40;
const GAP = 4;
const MIN_PART = 44;

const inset = ({ x, y, w, h }: Rect, by: number): Rect => ({
  x: x + by,
  y: y + by,
  w: Math.max(0, w - 2 * by),
  h: Math.max(0, h - 2 * by),
});

/** Splits a column among parts by size, none under a readable height. */
export function column(items: readonly Sized[], box: Rect): Map<string, Rect> {
  const floor = Math.min(MIN_PART, box.h / Math.max(1, items.length));
  const total = items.reduce((sum, item) => sum + item.size, 0) || 1;
  const small = items.filter((item) => (item.size / total) * box.h < floor);
  const rest = total - small.reduce((sum, item) => sum + item.size, 0) || 1;
  const free = box.h - small.length * floor;
  let y = box.y;
  return new Map(
    items.map((item) => {
      const h = small.includes(item) ? floor : (item.size / rest) * free;
      const rect = inset({ x: box.x, y, w: box.w, h }, GAP / 2);
      y += h;
      return [item.id, rect];
    }),
  );
}

const worst = (row: readonly number[], side: number): number => {
  const sum = row.reduce((a, b) => a + b, 0);
  return Math.max(
    ...row.map((v) => Math.max((side * side * v) / sum ** 2, sum ** 2 / (side * side * v))),
  );
};

/** A squarified treemap: areas by size, each block as near a square as it goes. */
export function treemap(items: readonly Sized[], box: Rect): Map<string, Rect> {
  const total = items.reduce((sum, item) => sum + item.size, 0);
  const placed = new Map<string, Rect>();
  if (total <= 0 || box.w <= 0 || box.h <= 0) {
    return new Map(items.map((item) => [item.id, { ...box, w: 0, h: 0 }]));
  }
  // No block under a hundredth of the box, or it could not be found.
  const areas = items.map((item) => Math.max(item.size / total, 0.01));
  const scale = (box.w * box.h) / areas.reduce((a, b) => a + b, 0);
  const queue = items
    .map((item, i) => ({ id: item.id, area: areas[i]! * scale }))
    .sort((a, b) => b.area - a.area);
  let free = box;
  while (queue.length > 0) {
    const side = Math.min(free.w, free.h);
    let count = 1;
    while (
      count < queue.length &&
      worst(
        queue.slice(0, count + 1).map((q) => q.area),
        side,
      ) <=
        worst(
          queue.slice(0, count).map((q) => q.area),
          side,
        )
    ) {
      count += 1;
    }
    const row = queue.splice(0, count);
    const sum = row.reduce((a, q) => a + q.area, 0);
    const thick = sum / side;
    const isWide = free.w >= free.h;
    let at = isWide ? free.y : free.x;
    for (const { id, area } of row) {
      const long = area / thick;
      const rect = isWide
        ? { x: free.x, y: at, w: thick, h: long }
        : { x: at, y: free.y, w: long, h: thick };
      placed.set(id, inset(rect, GAP / 2));
      at += long;
    }
    free = isWide
      ? { ...free, x: free.x + thick, w: free.w - thick }
      : { ...free, y: free.y + thick, h: free.h - thick };
  }
  return placed;
}

export interface PartBlock {
  part: Part;
  side: 'owned' | 'owed';
  size: number;
  lines: Line[];
}

export const NET = 'net';

interface Scene {
  parts: readonly PartBlock[];
  net: number;
  open: Part | null;
  openLine: string | null;
  size: { w: number; h: number };
  indexAt: number;
}

/** Every block's place for what is open: one set of blocks at each depth, so they only move. */
export function sceneOf({ parts, net, open, openLine, size, indexAt }: Scene): Map<string, Rect> {
  const { w, h } = size;
  const isNarrow = w < 640;
  const places = new Map<string, Rect>();
  if (!open) {
    const side = (name: 'owned' | 'owed'): Sized[] => [
      ...parts.filter((p) => p.side === name).map((p) => ({ id: p.part as string, size: p.size })),
      // What is left once what is owed is paid; short of it, it stands on the other side.
      ...(net >= 0 === (name === 'owed') ? [{ id: NET, size: Math.abs(net) }] : []),
    ];
    for (const [id, rect] of column(side('owned'), { x: 0, y: 0, w: w / 2, h }))
      places.set(id, rect);
    for (const [id, rect] of column(side('owed'), { x: w / 2, y: 0, w: w / 2, h }))
      places.set(id, rect);
  } else {
    // The other parts stand in a rail beside the open one (above it on a phone).
    const others = [...parts.map((p) => p.part as string).filter((id) => id !== open), NET];
    const railW = isNarrow ? w : Math.min(220, w * 0.22);
    const slotH = isNarrow ? 52 : 60;
    const perRow = isNarrow ? 3 : 1;
    const railH = isNarrow ? Math.ceil(others.length / perRow) * slotH : 0;
    others.forEach((id, i) =>
      places.set(
        id,
        inset(
          {
            x: ((i % perRow) * railW) / perRow,
            y: Math.floor(i / perRow) * slotH,
            w: railW / perRow,
            h: slotH,
          },
          GAP / 2,
        ),
      ),
    );
    places.set(
      open,
      inset(
        isNarrow ? { x: 0, y: railH, w, h: h - railH } : { x: railW, y: 0, w: w - railW, h },
        GAP / 2,
      ),
    );
  }
  for (const part of parts) {
    const frame = places.get(part.part)!;
    const box = inset({ ...frame, y: frame.y + HEAD - GAP, h: frame.h - HEAD + GAP }, GAP);
    const isRoomy = frame.h > HEAD + 24 && (!open || open === part.part);
    const sized = part.lines.map((line) => ({
      id: line.id,
      size: Math.abs(line.chf[indexAt] ?? 0),
    }));
    const opened = part.part === open ? sized.find((item) => item.id === openLine) : undefined;
    if (!isRoomy) {
      sized.forEach(({ id }) => places.set(id, { x: frame.x, y: frame.y + frame.h, w: 0, h: 0 }));
    } else if (opened) {
      const rest = sized.filter((item) => item !== opened);
      const share = rest.length === 0 ? 1 : isNarrow ? 0.72 : 0.74;
      const big = isNarrow ? { ...box, h: box.h * share } : { ...box, w: box.w * share };
      const small = isNarrow
        ? { ...box, y: box.y + big.h, h: box.h - big.h }
        : { ...box, x: box.x + big.w, w: box.w - big.w };
      places.set(opened.id, inset(big, GAP / 2));
      for (const [id, rect] of treemap(rest, small)) places.set(id, rect);
    } else {
      for (const [id, rect] of treemap(sized, box)) places.set(id, rect);
    }
  }
  return places;
}
