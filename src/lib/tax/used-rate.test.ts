import { describe, expect, it } from 'vitest';
import { createFormatter, DEFAULT_DISPLAY_SETTINGS } from '@/lib/format';
import { describeUsedRate } from './used-rate';

const fmt = createFormatter({ ...DEFAULT_DISPLAY_SETTINGS, numberFormat: 'dot' });

describe('describeUsedRate', () => {
  it('says whether the rate is a Tax FX rate or the app’s FX rate', () => {
    expect(describeUsedRate({ rateToChf: '0.95', source: 'tax' }, fmt)).toBe(
      'at 0,9500, Tax FX rate',
    );
    expect(describeUsedRate({ rateToChf: '0.94', source: 'fx' }, fmt)).toBe('at 0,9400, FX rate');
  });

  it('writes a Tax FX rate with every digit entered', () => {
    expect(describeUsedRate({ rateToChf: '0.0061234', source: 'tax' }, fmt)).toBe(
      'at 0,0061234, Tax FX rate',
    );
  });

  it('says nothing of an amount in CHF', () => {
    expect(describeUsedRate({ rateToChf: '1', source: 'base' }, fmt)).toBeNull();
  });
});
