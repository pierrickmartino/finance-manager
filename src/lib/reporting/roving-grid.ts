/**
 * Moving focus through a table of links with the arrow keys (a roving focus): the table is one
 * Tab stop, and inside it the arrows walk its cells. Cells are addressed as [row, column]; a cell
 * with nothing to open (an empty interval) is skipped.
 */

export type Cell = readonly [row: number, column: number];

/** Each row's cells: whether the cell holds a link to move to. */
export type LinkGrid = readonly (readonly boolean[])[];

const has = (grid: LinkGrid, [row, column]: Cell): boolean => grid[row]?.[column] === true;

/**
 * The first cell with a link from `from`, stepping by `step`, while it stays in the table. A row
 * shorter than the table (a heading spanning it) is stepped over, not taken for its edge.
 */
function walk(grid: LinkGrid, from: Cell, step: Cell): Cell | null {
  const width = Math.max(0, ...grid.map((row) => row.length));
  let at: Cell = [from[0] + step[0], from[1] + step[1]];
  while (at[0] >= 0 && at[0] < grid.length && at[1] >= 0 && at[1] < width) {
    if (has(grid, at)) return at;
    at = [at[0] + step[0], at[1] + step[1]];
  }
  return null;
}

/** Every cell with a link, in reading order: row by row, left to right. */
function linked(grid: LinkGrid): Cell[] {
  return grid.flatMap((row, r) => row.flatMap((isLink, c) => (isLink ? [[r, c] as Cell] : [])));
}

/**
 * Where a key moves focus from `at`: the arrows to the next cell with a link that way (none past
 * the table's edge), Home and End to the row's first and last, or with Ctrl (`isTableWide`) the
 * table's. Null for any other key, or when there is nowhere to go: the browser keeps it.
 */
export function nextCell(
  grid: LinkGrid,
  at: Cell,
  key: string,
  { isTableWide = false }: { isTableWide?: boolean } = {},
): Cell | null {
  switch (key) {
    case 'ArrowRight':
      return walk(grid, at, [0, 1]);
    case 'ArrowLeft':
      return walk(grid, at, [0, -1]);
    case 'ArrowDown':
      return walk(grid, at, [1, 0]);
    case 'ArrowUp':
      return walk(grid, at, [-1, 0]);
    case 'Home':
    case 'End': {
      const cells = isTableWide ? linked(grid) : linked(grid).filter(([r]) => r === at[0]);
      const target = key === 'Home' ? cells[0] : cells.at(-1);
      return target ?? null;
    }
    default:
      return null;
  }
}
