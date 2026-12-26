import { describe, expect, it } from 'vitest';
import { addHref, closeAddHref, readAddKind } from './add-param';

describe('readAddKind', () => {
  it('reads a known kind from the query', () => {
    expect(readAddKind('?add=bank')).toBe('bank');
    expect(readAddKind(new URLSearchParams('date=2026-12-01&add=manual-transaction'))).toBe(
      'manual-transaction',
    );
  });

  it('reads every kind the spec names', () => {
    const kinds = [
      'bank',
      'account',
      'manual-transaction',
      'balance-snapshot',
      'mortgage',
      'tranche',
      'real-estate',
      'valuation',
      'holder',
      'pension-asset',
      'pension-asset-value',
      'life-policy',
      'life-policy-value',
      'category',
      'category-group',
      'tag',
      'payee',
      'rule',
      'tax-group',
    ];
    expect(kinds.map((kind) => readAddKind(`add=${kind}`))).toEqual(kinds);
  });

  it('reads nothing when the query has no add', () => {
    expect(readAddKind('')).toBeNull();
    expect(readAddKind('?bank=42')).toBeNull();
  });

  it('ignores an unknown kind, so no drawer opens for it', () => {
    expect(readAddKind('?add=spaceship')).toBeNull();
    expect(readAddKind('?add=')).toBeNull();
    expect(readAddKind('?add=Bank')).toBeNull();
  });
});

describe('addHref', () => {
  it('opens the kind on the page', () => {
    expect(addHref('/banks', '', 'bank')).toBe('/banks?add=bank');
  });

  it('keeps the other query parameters', () => {
    expect(addHref('/accounts', '?date=2026-12-01&kind=savings', 'account')).toBe(
      '/accounts?date=2026-12-01&kind=savings&add=account',
    );
  });

  it('replaces a kind already open', () => {
    expect(addHref('/mortgages', 'add=mortgage&x=1', 'real-estate')).toBe(
      '/mortgages?add=real-estate&x=1',
    );
  });
});

describe('closeAddHref', () => {
  it('drops add and leaves a bare path when nothing else is set', () => {
    expect(closeAddHref('/banks', '?add=bank')).toBe('/banks');
  });

  it('keeps the other query parameters', () => {
    expect(closeAddHref('/transactions', '?selected=7&add=manual-transaction&q=rent')).toBe(
      '/transactions?selected=7&q=rent',
    );
  });

  it('sets and removes parameters as asked, for after a create', () => {
    expect(closeAddHref('/banks', 'add=bank&bank=old&x=1', { bank: 'new-id', x: null })).toBe(
      '/banks?bank=new-id',
    );
  });
});
