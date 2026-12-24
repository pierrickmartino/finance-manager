import { describe, expect, test } from 'vitest';
import { findNamed } from './find';
import { hasPreview, itemHref, type SearchItem, type SearchItemKind } from './items';

const named = (name: string, detail: string | null = null) => ({ name, detail });

describe('findNamed', () => {
  test('ignores case and accents', () => {
    const regie = named('Régie du Lac');

    expect(findNamed([regie, named('Coop')], 'REGIE')).toEqual([regie]);
  });

  test('needs every word, from the name or the detail', () => {
    const savings = named('Savings', 'BCGE · CHF');

    expect(findNamed([savings, named('Savings', 'UBS · CHF')], 'savings bcge')).toEqual([savings]);
  });

  test('puts names starting with the word first, then names holding it, then details', () => {
    const inDetail = named('Groceries', 'Coop things');
    const inside = named('My Coop');
    const starts = named('Coop Pronto');

    expect(findNamed([inDetail, inside, starts], 'coop')).toEqual([starts, inside, inDetail]);
  });

  test('gives everything back for a blank query', () => {
    expect(findNamed([named('A'), named('B')], '  ')).toHaveLength(2);
  });
});

describe('itemHref', () => {
  const href = (kind: SearchItemKind): string => {
    const item: SearchItem = {
      kind,
      id: 'i',
      name: 'Name',
      detail: null,
      parentId: 'p',
      isArchived: false,
    };
    return itemHref(item);
  };

  test('opens an item on its own page, or on its list', () => {
    expect(href('account')).toBe('/accounts/i');
    expect(href('payee')).toBe('/payees?payee=i');
    expect(href('category')).toBe('/categories?group=p&category=i');
    expect(href('group')).toBe('/categories?group=i');
    expect(href('tag')).toBe('/tags?tag=i');
    expect(href('bank')).toBe('/banks?bank=i');
    expect(href('rule')).toBe('/rules?rule=i');
    expect(href('mortgage')).toBe('/mortgages/i');
    expect(href('real-estate')).toBe('/mortgages/real-estate/i');
    expect(href('pension-asset')).toBe('/accounts/pension/assets/i');
    expect(href('life-policy')).toBe('/accounts/pension/life-policies/i');
  });
});

test('only kinds with Transactions of their own have a preview', () => {
  expect(hasPreview('payee')).toBe(true);
  expect(hasPreview('bank')).toBe(false);
});
