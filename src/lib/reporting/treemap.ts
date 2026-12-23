/**
 * A squarified treemap (Bruls, Huizing and van Wijk, 2000): a box cut into one rectangle per value,
 * its area the value's share, laid in rows whose rectangles stay as close to square as they can.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const sumOf = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);

/** The longest side over the shortest of the row's least square rectangle, laid along `side`. */
function worstRatio(areas: readonly number[], side: number): number {
  const depth = sumOf(areas) / side;
  return Math.max(
    ...areas.map((area) => {
      const length = area / depth;
      return Math.max(length / depth, depth / length);
    }),
  );
}

/** How many of `areas` the next row takes: as many as keep making it squarer. */
function rowLength(areas: readonly number[], side: number): number {
  let count = 1;
  while (
    count < areas.length &&
    worstRatio(areas.slice(0, count + 1), side) <= worstRatio(areas.slice(0, count), side)
  ) {
    count += 1;
  }
  return count;
}

/** `areas` cut out of `box`, a row at a time along its shorter side. */
function layRows(areas: readonly number[], box: Rect): Rect[] {
  if (areas.length === 0) return [];
  const isUpright = box.w >= box.h;
  const side = isUpright ? box.h : box.w;
  const row = areas.slice(0, rowLength(areas, side));
  const depth = sumOf(row) / side;
  const rects = row.map((area, i): Rect => {
    const before = sumOf(row.slice(0, i)) / depth;
    const length = area / depth;
    return isUpright
      ? { x: box.x, y: box.y + before, w: depth, h: length }
      : { x: box.x + before, y: box.y, w: length, h: depth };
  });
  const rest: Rect = isUpright
    ? { ...box, x: box.x + depth, w: Math.max(0, box.w - depth) }
    : { ...box, y: box.y + depth, h: Math.max(0, box.h - depth) };
  const left = areas.slice(row.length);
  // Rounding can use the box up just before its last sliver.
  if (rest.w * rest.h === 0) return [...rects, ...left.map(() => ({ ...rest, w: 0, h: 0 }))];
  return [...rects, ...layRows(left, rest)];
}

/**
 * One rectangle per value (each above zero), in the values' order. The largest is laid first,
 * whatever the order, or a small value before a large one would be drawn as a sliver.
 */
export function squarify(values: readonly number[], width: number, height: number): Rect[] {
  const area = width * height;
  if (area <= 0) return values.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
  const sum = sumOf(values);
  const largestFirst = values.map((_, i) => i).sort((a, b) => values[b]! - values[a]!);
  const laid = layRows(
    largestFirst.map((i) => (values[i]! / sum) * area),
    { x: 0, y: 0, w: width, h: height },
  );
  const placeOf = new Map(largestFirst.map((i, place) => [i, place]));
  return values.map((_, i) => laid[placeOf.get(i)!]!);
}
