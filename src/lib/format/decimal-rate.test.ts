import { describe, expect, it } from 'vitest';
import { parseDecimalRate } from './decimal-rate';

describe('parseDecimalRate', () => {
  it.each([
    ['0.9412', { whole: '0', fraction: '9412' }],
    ['1', { whole: '1', fraction: '' }],
    ['1234.5', { whole: '1234', fraction: '5' }],
  ])('splits the FX rate %s into its whole and fraction digits', (text, expected) => {
    expect(parseDecimalRate(text)).toEqual(expected);
  });

  it.each(['', '-0.94', '0,94', '.94', '0.', 'abc'])('rejects "%s"', (text) => {
    expect(() => parseDecimalRate(text)).toThrow(
      `FX rate must be a positive decimal, got "${text}"`,
    );
  });
});
