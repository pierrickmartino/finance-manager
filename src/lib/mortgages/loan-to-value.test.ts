import { describe, expect, it } from 'vitest';
import { loanToValueTone } from './loan-to-value';

describe('loanToValueTone', () => {
  it('reads an unknown Loan-to-value as missing', () => {
    expect(loanToValueTone(null)).toBe('missing');
  });

  it('reads up to two thirds as within first-rank lending', () => {
    expect(loanToValueTone(0)).toBe('within');
    expect(loanToValueTone(2 / 3)).toBe('within');
  });

  it('asks for attention above two thirds, up to 80%', () => {
    expect(loanToValueTone(0.67)).toBe('above-first-rank');
    expect(loanToValueTone(0.8)).toBe('above-first-rank');
  });

  it('reads above 80% as past the usual maximum', () => {
    expect(loanToValueTone(0.8001)).toBe('above-maximum');
  });
});
