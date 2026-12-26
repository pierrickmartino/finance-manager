import { describe, expect, test } from 'vitest';
import type { SearchItem, SearchItemKind } from '@/lib/search/items';
import { siblingsOf, trailOf } from './breadcrumb-trail';

const item = (kind: SearchItemKind, id: string, parentId: string | null = null): SearchItem => ({
  kind,
  id,
  name: `${kind} ${id}`,
  detail: null,
  parentId,
  isArchived: false,
});
const ITEMS = [
  item('account', 'a1'),
  item('account', 'a2'),
  item('payee', 'p1'),
  item('group', 'g1'),
  item('category', 'c1', 'g1'),
  item('category', 'c2', 'g1'),
  item('category', 'c3', 'g2'),
  item('real-estate', 'r1'),
  item('pension-asset', 's1'),
];

/** The trail of a URL as [label, href] pairs, its page first. */
function trail(url: string) {
  const { pathname, searchParams } = new URL(url, 'http://app');
  const found = trailOf(pathname, searchParams, ITEMS);
  return found && [found.page.label, ...found.crumbs.map((crumb) => [crumb.label, crumb.href])];
}

describe('trailOf', () => {
  test('names the page and its navigation group', () => {
    expect(trailOf('/accounts', new URLSearchParams(), [])).toMatchObject({
      group: 'Money',
      page: { label: 'Accounts' },
      crumbs: [],
    });
    expect(trailOf('/history', new URLSearchParams(), [])?.group).toBeNull();
  });

  test('names the item whose page is open', () => {
    expect(trail('/accounts/a1')).toEqual(['Accounts', ['account a1', '/accounts/a1']]);
  });

  test("goes back up from an Import to its Account's Manage tab", () => {
    expect(trail('/accounts/a1/imports/x')).toEqual([
      'Accounts',
      ['account a1', '/accounts/a1?tab=manage'],
      ['Import', null],
    ]);
  });

  test('says whether every Rule or the one in the URL is applied', () => {
    expect(trail('/rules/apply')).toEqual(['Rules', ['Apply all Rules', null]]);
    expect(trail('/rules/apply?ruleId=u1')).toEqual(['Rules', ['Apply Rule', null]]);
  });

  test('passes through Pension, which has a page of its own', () => {
    expect(trail('/accounts/pension/assets/s1')).toEqual([
      'Accounts',
      ['Pension', '/accounts/pension'],
      ['pension-asset s1', '/accounts/pension/assets/s1'],
    ]);
  });

  test('names the real estate under Mortgages', () => {
    expect(trail('/mortgages/real-estate/r1')).toEqual([
      'Mortgages',
      ['real-estate r1', '/mortgages/real-estate/r1'],
    ]);
  });

  test('names what a list page has open in its URL', () => {
    expect(trail('/payees?payee=p1')).toEqual(['Payees', ['payee p1', '/payees?payee=p1']]);
    expect(trail('/categories?group=g1&category=c1')).toEqual([
      'Categories',
      ['group g1', '/categories?group=g1'],
      ['category c1', '/categories?group=g1&category=c1'],
    ]);
  });

  test('leaves out an item it has no name for', () => {
    expect(trail('/accounts/gone')).toEqual(['Accounts']);
  });

  test('knows something is open before it has its name', () => {
    const hasOpen = (path: string, query = '') =>
      trailOf(path, new URLSearchParams(query), [])?.hasOpen;

    expect(hasOpen('/accounts/a1')).toBe(true);
    expect(hasOpen('/payees', 'payee=p1')).toBe(true);
    expect(hasOpen('/payees', 'q=coop')).toBe(false);
  });

  test('puts a Drill-down under the page it was opened from', () => {
    expect(trail('/drill?origin=analytics')).toEqual(['Analytics', ['Drill-down', null]]);
    expect(trail('/drill?origin=tags')).toEqual(['Tags', ['Drill-down', null]]);
  });

  test('puts an Import preview under Accounts', () => {
    expect(trail('/imports/x')).toEqual(['Accounts', ['Import', null]]);
  });

  test('is null outside the navigation', () => {
    expect(trail('/nowhere')).toBeNull();
  });
});

describe('siblingsOf', () => {
  test("are its kind's, a Category's within its own group", () => {
    const ids = (of: SearchItem) => siblingsOf(of, ITEMS).map((sibling) => sibling.id);

    expect(ids(ITEMS[0]!)).toEqual(['a1', 'a2']);
    expect(ids(ITEMS[4]!)).toEqual(['c1', 'c2']);
  });
});
