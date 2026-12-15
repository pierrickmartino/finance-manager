import { describe, expect, it } from 'vitest';
import { realEstateDateOf, realEstateHref } from './view';

const TODAY = '2026-12-15';

describe('the Real Estate page date', () => {
  it('reads a valid ?date=, else today', () => {
    expect(realEstateDateOf({ date: '2025-06-30' }, TODAY)).toBe('2025-06-30');
    expect(realEstateDateOf({ date: '2025-02-30' }, TODAY)).toBe(TODAY);
    expect(realEstateDateOf({ date: 'soon' }, TODAY)).toBe(TODAY);
    expect(realEstateDateOf({ date: ['2025-06-30', '2025-07-01'] }, TODAY)).toBe(TODAY);
    expect(realEstateDateOf({}, TODAY)).toBe(TODAY);
  });

  it('links to a date, leaving today out of the URL', () => {
    expect(realEstateHref('re-1', '2025-06-30', TODAY)).toBe(
      '/mortgages/real-estate/re-1?date=2025-06-30',
    );
    expect(realEstateHref('re-1', TODAY, TODAY)).toBe('/mortgages/real-estate/re-1');
  });
});
