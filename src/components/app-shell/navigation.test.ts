import { describe, expect, test } from 'vitest';
import { FOOTER_LINKS, NAV_GROUPS, isActive } from './navigation';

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

  test('marks a page of the bar as its own', () => {
    expect(isActive('/settings', '/settings')).toBe(true);
    expect(isActive('/history', '/history')).toBe(true);
  });
});

describe('NAV_GROUPS', () => {
  test('groups the pages as Overview, Money and Organize', () => {
    expect(NAV_GROUPS.map((group) => group.label)).toEqual(['Overview', 'Money', 'Organize']);
  });

  test('lists Analytics, Financial health, then Categories per interval under Overview', () => {
    expect(NAV_GROUPS[0]?.links.map((link) => [link.label, link.href])).toEqual([
      ['Analytics', '/analytics'],
      ['Financial health', '/financial-health'],
      ['Categories per interval', '/analytics/categories'],
    ]);
  });

  test('has no Dashboards or Widgets (ADR-0023)', () => {
    const hrefs = NAV_GROUPS.flatMap((group) => group.links.map((link) => link.href));

    expect(hrefs).not.toContain('/dashboards');
    expect(hrefs).not.toContain('/widgets');
  });
});

describe('FOOTER_LINKS', () => {
  test('are History then Settings, the icons beside the bell', () => {
    expect(FOOTER_LINKS.map((link) => link.href)).toEqual(['/history', '/settings']);
  });

  test('together with the groups, cover every destination exactly once', () => {
    const hrefs = [
      ...NAV_GROUPS.flatMap((group) => group.links.map((link) => link.href)),
      ...FOOTER_LINKS.map((link) => link.href),
    ];

    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect([...hrefs].sort()).toEqual(
      [
        '/analytics',
        '/analytics/categories',
        '/financial-health',
        '/transactions',
        '/recurring-payments',
        '/unclassified',
        '/accounts',
        '/mortgages',
        '/tax',
        '/categories',
        '/payees',
        '/tags',
        '/rules',
        '/banks',
        '/history',
        '/settings',
      ].sort(),
    );
  });
});
