import { describe, expect, it } from 'vitest';
import { parsePlace, placeKey, RETURN_PLACE_TTL_MS, serializePlace } from './return-place';

const NOW = 1_800_000_000_000;

describe('return place', () => {
  it('keys a place by the page and its query, so each Period keeps its own', () => {
    expect(placeKey('/analytics/categories', '?period=all-time')).toBe(
      'return-place:/analytics/categories?period=all-time',
    );
    expect(placeKey('/analytics/categories', '')).toBe('return-place:/analytics/categories');
  });

  it('reads back the place it wrote', () => {
    const place = { left: 320, top: 140, href: '/drill?x=1', at: NOW };
    expect(parsePlace(serializePlace(place), NOW + 1000)).toEqual(place);
  });

  it('forgets a place left longer ago than the time it is kept', () => {
    const place = { left: 1, top: 2, href: null, at: NOW };
    expect(parsePlace(serializePlace(place), NOW + RETURN_PLACE_TTL_MS + 1)).toBeNull();
  });

  it('ignores anything that is not a place it wrote', () => {
    for (const raw of [null, '', 'not json', '{"left":"a"}', '[]', '{"left":1,"top":2,"at":3}']) {
      expect(parsePlace(raw, NOW)).toBeNull();
    }
  });
});
