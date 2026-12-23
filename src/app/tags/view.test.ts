import { describe, expect, test } from 'vitest';
import type { Tag } from '@/server/services/tags';
import { filterTags, selectTag, shownTags } from './view';

function tag(name: string, transactionCount = 0): Tag {
  return { id: `g-${name}`, name, transactionCount };
}

describe('filterTags', () => {
  const tags = [tag('Vacation 2024'), tag('VACATION 2025'), tag('Business')];

  test('keeps the Tags whose name contains the query, ignoring case', () => {
    expect(filterTags(tags, 'vacation').map((g) => g.name)).toEqual([
      'Vacation 2024',
      'VACATION 2025',
    ]);
  });

  test('keeps every Tag when the query is empty or blank', () => {
    expect(filterTags(tags, '')).toHaveLength(3);
    expect(filterTags(tags, '   ')).toHaveLength(3);
  });

  test('ignores accents and repeated spaces', () => {
    expect(filterTags([tag('Été  2025')], 'ete 2025').map((g) => g.name)).toEqual(['Été  2025']);
  });
});

describe('selectTag', () => {
  const tags = [tag('Business'), tag('Kids'), tag('Vacation')];

  test('returns the Tag the URL names', () => {
    expect(selectTag(tags, 'g-Business')?.name).toBe('Business');
  });

  test('opens none when the URL names none, or one that is gone', () => {
    expect(selectTag(tags, undefined)).toBeUndefined();
    expect(selectTag(tags, 'g-gone')).toBeUndefined();
  });
});

describe('shownTags', () => {
  const tags = [tag('Business'), tag('Kids'), tag('Kitchen')];

  test('shows what the filter keeps, and the open Tag even when the filter hides it', () => {
    expect(shownTags(tags, 'ki', undefined).map((g) => g.name)).toEqual(['Kids', 'Kitchen']);
    expect(shownTags(tags, 'ki', 'g-Business').map((g) => g.name)).toEqual([
      'Business',
      'Kids',
      'Kitchen',
    ]);
  });
});
