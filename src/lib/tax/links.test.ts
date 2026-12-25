import { describe, expect, it } from 'vitest';
import { taxDrillHref, taxHref } from './links';

describe('taxHref', () => {
  it('always names the Tax year, so a link kept past New Year shows the same one', () => {
    expect(taxHref(2025)).toBe('/tax?year=2025');
  });
});

describe('taxDrillHref', () => {
  it('names the Tax year, the section and what is opened in it', () => {
    expect(taxDrillHref({ year: 2025, section: 'tax-group', id: 'g1' })).toBe(
      '/tax/drill?year=2025&section=tax-group&id=g1',
    );
  });
});
