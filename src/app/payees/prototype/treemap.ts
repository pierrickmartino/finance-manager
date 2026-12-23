/* PROTOTYPE, throwaway: a squarified treemap (Bruls, Huizing, van Wijk). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A rectangle per value, in order, their areas in proportion. Largest first reads best. */
export function squarify(values: readonly number[], width: number, height: number): Rect[] {
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum <= 0) return values.map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
  const areas = values.map((value) => (value / sum) * width * height);
  const rects: Rect[] = [];
  let free: Rect = { x: 0, y: 0, w: width, h: height };
  let i = 0;
  while (i < areas.length) {
    const side = Math.min(free.w, free.h);
    const worst = (end: number) => {
      const row = areas.slice(i, end);
      const total = row.reduce((a, b) => a + b, 0);
      return Math.max(
        (side * side * Math.max(...row)) / (total * total),
        (total * total) / (side * side * Math.min(...row)),
      );
    };
    let end = i + 1;
    while (end < areas.length && worst(end + 1) <= worst(end)) end++;
    const total = areas.slice(i, end).reduce((a, b) => a + b, 0);
    const depth = side > 0 ? total / side : 0;
    const isColumn = free.w >= free.h;
    let along = 0;
    for (; i < end; i++) {
      const length = depth > 0 ? areas[i]! / depth : 0;
      rects.push(
        isColumn
          ? { x: free.x, y: free.y + along, w: depth, h: length }
          : { x: free.x + along, y: free.y, w: length, h: depth },
      );
      along += length;
    }
    free = isColumn
      ? { ...free, x: free.x + depth, w: Math.max(0, free.w - depth) }
      : { ...free, y: free.y + depth, h: Math.max(0, free.h - depth) };
  }
  return rects;
}
