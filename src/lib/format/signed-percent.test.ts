import { describe, expect, it } from 'vitest';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS, formatSignedPercent } from '.';

describe('formatSignedPercent', () => {
  const { percent } = createFormatter(DEFAULT_DISPLAY_SETTINGS);

  it.each([
    [0.0123, '+1.2%'],
    [-0.01, '-1.0%'],
    [0, '0.0%'],
  ])('signs the share %d as %s', (share, expected) => {
    expect(formatSignedPercent(share, percent)).toBe(expected);
  });

  it('takes the minus sign it is given', () => {
    expect(formatSignedPercent(-0.6, (share) => `${Math.round(share * 100)}%`, '−')).toBe('−60%');
  });
});
