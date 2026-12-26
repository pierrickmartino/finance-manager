import { describe, expect, it } from 'vitest';
import { taxDrillHref, taxDrillOf, taxExportHref, taxHref } from './links';

describe('taxHref', () => {
  it('always names the Tax year, so a link kept past New Year shows the same one', () => {
    expect(taxHref(2025)).toBe('/tax?year=2025');
  });
});

describe('taxExportHref', () => {
  it('downloads the Tax year shown', () => {
    expect(taxExportHref(2025)).toBe('/api/tax/export?year=2025');
  });
});

describe('taxDrillHref', () => {
  it('names the Tax year, the section and what is opened in it', () => {
    expect(taxDrillHref({ year: 2025, section: 'tax-group', id: 'g1' })).toBe(
      '/tax/drill?year=2025&section=tax-group&id=g1',
    );
  });

  it('names the Account when only its part is opened', () => {
    expect(taxDrillHref({ year: 2025, section: 'category', id: 'c1', accountId: 'a1' })).toBe(
      '/tax/drill?year=2025&section=category&id=c1&account=a1',
    );
  });
});

describe('taxDrillOf', () => {
  it('reads back the total a link names', () => {
    expect(taxDrillOf({ year: '2025', section: 'tax-group', id: 'g1' })).toEqual({
      section: 'tax-group',
      id: 'g1',
    });
    expect(
      taxDrillOf({ year: '2025', section: 'category', id: 'c1', account: 'a1' }),
    ).toMatchObject({ section: 'category', accountId: 'a1' });
    expect(taxDrillOf({ section: 'mortgage', id: 'm1' })).toMatchObject({ section: 'mortgage' });
    expect(taxDrillOf({ section: 'contribution', id: 'h1' })).toMatchObject({ id: 'h1' });
  });

  it('reads none from a link that names no total', () => {
    const target = { section: 'category', id: 'c1' };
    expect(taxDrillOf({})).toBeNull();
    expect(taxDrillOf({ ...target, section: 'other' })).toBeNull();
    expect(taxDrillOf({ ...target, id: ['c1', 'c2'] })).toBeNull();
    // Not the whole Category: the link meant one Account
    expect(taxDrillOf({ ...target, account: ['a1', 'a2'] })).toBeNull();
  });
});
