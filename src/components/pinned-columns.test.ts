import { describe, expect, it } from 'vitest';
import { pinnedOffsets } from './pinned-columns';

describe('pinnedOffsets', () => {
  it('holds Total one spacing left of the Average, both held one spacing in from the right', () => {
    // Average 96px wide, Total 104px, 4px border spacing.
    expect(pinnedOffsets({ total: 104, average: 96 }, 4)).toEqual({
      totalRight: 104,
      pinnedWidth: 212,
    });
  });

  it('holds Total at the right when there is no Average', () => {
    expect(pinnedOffsets({ total: 104, average: null }, 4)).toEqual({
      totalRight: 4,
      pinnedWidth: 112,
    });
  });
});
