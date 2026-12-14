import { describe, expect, it } from 'vitest';
import { basisPointsText, formatBasisPoints, parseBasisPoints } from './basis-points';

describe('basis points', () => {
  it('reads a percentage with up to two decimals in the number format', () => {
    expect(parseBasisPoints('1.25', 'apostrophe')).toBe(125);
    expect(parseBasisPoints(' 0.8 ', 'apostrophe')).toBe(80);
    expect(parseBasisPoints('2', 'apostrophe')).toBe(200);
    expect(parseBasisPoints('1,25', 'dot')).toBe(125);
  });

  it('refuses text that is no percentage with two decimals', () => {
    expect(parseBasisPoints('1.255', 'apostrophe')).toBeNull();
    expect(parseBasisPoints('abc', 'apostrophe')).toBeNull();
    expect(parseBasisPoints('', 'apostrophe')).toBeNull();
  });

  it('writes basis points as a percentage in the number format', () => {
    expect(formatBasisPoints(125, 'apostrophe')).toBe('1.25%');
    expect(formatBasisPoints(80, 'dot')).toBe('0,80%');
    expect(basisPointsText(180, 'apostrophe')).toBe('1.80');
  });
});
