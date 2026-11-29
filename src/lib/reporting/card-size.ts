/**
 * A Card's size in cells: `w` of 12 columns, and `h` rows of a fixed height. Analytics lays its
 * Cards out by their own widths; the height in rows is what a Card's placeholder takes while
 * its figures load, so the page doesn't jump when they arrive.
 */
export interface Size {
  w: number;
  h: number;
}

/** The height of one row, in px; a Card `h` rows tall also spans the `h - 1` gaps. */
const ROW_HEIGHT_PX = 40;
/** The gap between rows, in px (Tailwind `gap-5`). */
const ROW_GAP_PX = 20;

/** How tall `rows` rows are, with the gaps between them, in px. */
export function rowsHeight(rows: number): number {
  return rows * ROW_HEIGHT_PX + (rows - 1) * ROW_GAP_PX;
}
