import { describe, expect, it } from 'vitest';
import { scrollFadeMask, scrollEdges } from './scroll-fade';

describe('scrollEdges', () => {
  it('has nothing hidden when the content fits', () => {
    expect(scrollEdges({ scrollLeft: 0, scrollWidth: 600, clientWidth: 600 })).toEqual({
      before: false,
      after: false,
    });
  });

  it('has more after at the start, more on both sides in the middle, more before at the end', () => {
    const at = (scrollLeft: number) =>
      scrollEdges({ scrollLeft, scrollWidth: 900, clientWidth: 600 });

    expect(at(0)).toEqual({ before: false, after: true });
    expect(at(150)).toEqual({ before: true, after: true });
    expect(at(300)).toEqual({ before: true, after: false });
  });

  it('treats the last pixel as the end: zoom leaves fractional scroll positions', () => {
    expect(scrollEdges({ scrollLeft: 299.4, scrollWidth: 900, clientWidth: 600 }).after).toBe(
      false,
    );
  });
});

describe('scrollFadeMask', () => {
  it('is none with nothing hidden', () => {
    expect(scrollFadeMask({ before: false, after: false })).toBeUndefined();
  });

  it('fades only the side with more to see', () => {
    expect(scrollFadeMask({ before: false, after: true })).toBe(
      'linear-gradient(to right, #000 0, #000 calc(100% - 2rem), transparent 100%)',
    );
    expect(scrollFadeMask({ before: true, after: false })).toBe(
      'linear-gradient(to right, transparent 0, #000 2rem, #000 100%)',
    );
    expect(scrollFadeMask({ before: true, after: true })).toBe(
      'linear-gradient(to right, transparent 0, #000 2rem, #000 calc(100% - 2rem), transparent 100%)',
    );
  });
});
