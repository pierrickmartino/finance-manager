import { describe, expect, it } from 'vitest';
import { realEstateHref } from './links';

describe('a Real Estate page link', () => {
  it('keeps a date, and reads today without one', () => {
    expect(realEstateHref('re-1', '2025-01-01')).toBe(
      '/mortgages/real-estate/re-1?date=2025-01-01',
    );
    expect(realEstateHref('re-1', '')).toBe('/mortgages/real-estate/re-1');
    expect(realEstateHref('re-1')).toBe('/mortgages/real-estate/re-1');
  });
});
