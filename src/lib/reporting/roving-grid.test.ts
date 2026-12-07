import { describe, expect, it } from 'vitest';
import { nextCell } from './roving-grid';

/**
 * A table's cells with a link (true) or without (false, an empty cell): three rows, the last
 * missing its first two cells.
 */
const GRID = [
  [true, true, true, true],
  [true, false, true, true],
  [false, false, true, true],
];

describe('nextCell', () => {
  it('moves left and right along a row, skipping cells with nothing to open, and stops at its ends', () => {
    expect(nextCell(GRID, [1, 0], 'ArrowRight')).toEqual([1, 2]);
    expect(nextCell(GRID, [1, 2], 'ArrowLeft')).toEqual([1, 0]);
    expect(nextCell(GRID, [0, 3], 'ArrowRight')).toBeNull();
    expect(nextCell(GRID, [2, 2], 'ArrowLeft')).toBeNull();
  });

  it('moves up and down a column, skipping rows with nothing there', () => {
    expect(nextCell(GRID, [0, 2], 'ArrowDown')).toEqual([1, 2]);
    expect(nextCell(GRID, [0, 1], 'ArrowDown')).toBeNull();
    expect(nextCell(GRID, [0, 0], 'ArrowDown')).toEqual([1, 0]);
    expect(nextCell(GRID, [2, 3], 'ArrowUp')).toEqual([1, 3]);
  });

  it('moves up and down past a shorter row, such as a heading across the table', () => {
    // A tree heatmap's section heading is one cell spanning the row, holding no link.
    const tree = [[false, true, true], [false], [false, true, false]];
    expect(nextCell(tree, [0, 2], 'ArrowDown')).toBeNull();
    expect(nextCell(tree, [0, 1], 'ArrowDown')).toEqual([2, 1]);
    expect(nextCell(tree, [2, 1], 'ArrowUp')).toEqual([0, 1]);
  });

  it('jumps to the first or last cell of the row with Home and End, of the table with Ctrl', () => {
    expect(nextCell(GRID, [2, 3], 'Home')).toEqual([2, 2]);
    expect(nextCell(GRID, [1, 0], 'End')).toEqual([1, 3]);
    expect(nextCell(GRID, [2, 3], 'Home', { isTableWide: true })).toEqual([0, 0]);
    expect(nextCell(GRID, [0, 0], 'End', { isTableWide: true })).toEqual([2, 3]);
  });

  it('leaves any other key to the browser', () => {
    for (const key of ['Tab', 'Enter', ' ', 'a']) expect(nextCell(GRID, [0, 0], key)).toBeNull();
  });
});
