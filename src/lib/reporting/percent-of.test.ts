import { describe, expect, it } from 'vitest';
import { percentOf } from './percent-of';

describe('percentOf', () => {
  it('gives a change as a share of the earlier value', () => {
    expect(percentOf(25, 100)).toBe(0.25);
    expect(percentOf(-25, 100)).toBe(-0.25);
  });

  it('gives none where it says nothing: no base, a flipped sign, a tiny base', () => {
    expect(percentOf(25, 0)).toBeNull();
    expect(percentOf(25, -100)).toBeNull();
    expect(percentOf(-150, 100)).toBeNull();
    expect(percentOf(1001, 100)).toBeNull();
  });

  it("measures against the earlier value's size when asked, so a loss shrinking is a rise", () => {
    expect(percentOf(25, -100, 'size')).toBe(0.25);
  });
});
