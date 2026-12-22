export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** PROTOTYPE: a squarified treemap; `values` largest first, the boxes in the same order. */
export function squarify(values: readonly number[], width: number, height: number): Box[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0 || width <= 0) return [];
  const areas = values.map((value) => (value / total) * width * height);
  const place = (rest: readonly number[], free: Box): Box[] => {
    if (rest.length === 0) return [];
    const side = Math.min(free.w, free.h);
    const worst = (row: readonly number[]) => {
      const sum = row.reduce((a, b) => a + b, 0);
      return Math.max(
        (side * side * Math.max(...row)) / (sum * sum),
        (sum * sum) / (side * side * Math.min(...row)),
      );
    };
    const grow = (count: number): number =>
      count < rest.length && worst(rest.slice(0, count + 1)) <= worst(rest.slice(0, count))
        ? grow(count + 1)
        : count;
    const row = rest.slice(0, grow(1));
    const depth = row.reduce((a, b) => a + b, 0) / side;
    const isColumn = free.w >= free.h;
    const boxes = row.map((area, index) => {
      const before = row.slice(0, index).reduce((a, b) => a + b, 0) / depth;
      return isColumn
        ? { x: free.x, y: free.y + before, w: depth, h: area / depth }
        : { x: free.x + before, y: free.y, w: area / depth, h: depth };
    });
    const left = isColumn
      ? { x: free.x + depth, y: free.y, w: free.w - depth, h: free.h }
      : { x: free.x, y: free.y + depth, w: free.w, h: free.h - depth };
    return [...boxes, ...place(rest.slice(row.length), left)];
  };
  return place(areas, { x: 0, y: 0, w: width, h: height });
}
