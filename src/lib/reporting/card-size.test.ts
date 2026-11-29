import { describe, expect, it } from 'vitest';
import { rowsHeight } from './card-size';

describe('rowsHeight', () => {
  it('spans the rows and the gaps between them', () => {
    // 6 rows of 40px and the 5 gaps of 20px between them.
    expect(rowsHeight(6)).toBe(340);
  });

  it('is one row with no gap for a single row', () => {
    expect(rowsHeight(1)).toBe(40);
  });
});
