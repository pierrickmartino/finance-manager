import { describe, expect, test } from 'vitest';
import { NAV_GROUPS, PRIMARY_LINKS, isActive, overflowGroups } from './navigation';

describe('isActive', () => {
  test('matches the exact path', () => {
    expect(isActive('/transactions', '/transactions')).toBe(true);
  });

  test('matches nested paths under the link', () => {
    expect(isActive('/accounts/42/imports/7', '/accounts')).toBe(true);
  });

  test('does not match a path that only shares a prefix', () => {
    expect(isActive('/tagsets', '/tags')).toBe(false);
  });

  test('leaves a page to its own link when it nests under another link', () => {
    expect(isActive('/analytics/categories', '/analytics/categories')).toBe(true);
    expect(isActive('/analytics/categories', '/analytics')).toBe(false);
    expect(isActive('/analytics', '/analytics')).toBe(true);
  });
});

describe('NAV_GROUPS', () => {
  test('lists Analytics then Categories per interval under Overview', () => {
    expect(NAV_GROUPS[0]?.label).toBe('Overview');
    expect(NAV_GROUPS[0]?.links.map((link) => [link.label, link.href])).toEqual([
      ['Analytics', '/analytics'],
      ['Categories per interval', '/analytics/categories'],
    ]);
  });

  test('has no Dashboards or Widgets (ADR-0023)', () => {
    const hrefs = NAV_GROUPS.flatMap((group) => group.links.map((link) => link.href));

    expect(hrefs).not.toContain('/dashboards');
    expect(hrefs).not.toContain('/widgets');
  });

  test('lists every destination exactly once', () => {
    const hrefs = NAV_GROUPS.flatMap((group) => group.links.map((link) => link.href));

    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toEqual(
      expect.arrayContaining([
        '/analytics',
        '/analytics/categories',
        '/transactions',
        '/recurring-payments',
        '/unclassified',
        '/accounts',
        '/categories',
        '/payees',
        '/tags',
        '/rules',
        '/banks',
        '/history',
        '/settings',
      ]),
    );
    expect(hrefs).toHaveLength(13);
  });
});

describe('PRIMARY_LINKS', () => {
  test('are the four pills of the top bar, Analytics first', () => {
    expect(PRIMARY_LINKS.map((link) => link.href)).toEqual([
      '/analytics',
      '/transactions',
      '/accounts',
      '/categories',
    ]);
  });
});

describe('overflowGroups', () => {
  test('keeps every other destination, in its group, for the More menu', () => {
    const groups = overflowGroups();

    expect(groups.map((group) => group.label)).toEqual(['Overview', 'Money', 'Organize', 'System']);
    expect(groups.flatMap((group) => group.links.map((link) => link.href))).toEqual([
      '/analytics/categories',
      '/recurring-payments',
      '/unclassified',
      '/payees',
      '/tags',
      '/rules',
      '/banks',
      '/history',
      '/settings',
    ]);
  });

  test('together with the pills, covers every destination exactly once', () => {
    const hrefs = [
      ...PRIMARY_LINKS.map((link) => link.href),
      ...overflowGroups().flatMap((group) => group.links.map((link) => link.href)),
    ];
    const all = NAV_GROUPS.flatMap((group) => group.links.map((link) => link.href));

    expect([...hrefs].sort()).toEqual([...all].sort());
  });
});
