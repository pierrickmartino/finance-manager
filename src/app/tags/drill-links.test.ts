import { describe, expect, test } from 'vitest';
import { backLink, originFromParams } from '@/lib/reporting/drill-origin';
import {
  cellFromParams,
  DEFAULT_REPORT_QUERY,
  queryFromParams,
  type UrlParams,
} from '@/lib/reporting/report-params';
import type { ReportQuery } from '@/server/services/reporting/query';
import { tagDrillHref } from './drill-links';
import { tagsLocationOf } from '@/lib/tags/location';

const TAG_ID = '0b6f4c1e-3a52-4d8e-9a7e-1f2d3c4b5a60';

const QUERY: ReportQuery = {
  ...DEFAULT_REPORT_QUERY,
  dateRange: { kind: 'fixed', from: '2025-01-01', to: '2025-03-20' },
  filters: { tagIds: [TAG_ID], direction: 'out' },
  rows: null,
  columns: null,
  includeCapital: true,
};

function paramsOf(href: string): UrlParams {
  return Object.fromEntries(new URL(href, 'http://x').searchParams);
}

describe('tagDrillHref', () => {
  test("opens the figure's own query, with the way back to the page as it stands", () => {
    const location = tagsLocationOf({ tag: TAG_ID, q: 'trip', period: 'year-to-date' });
    const href = tagDrillHref(location, QUERY);
    const params = paramsOf(href);

    expect(href.startsWith('/drill?')).toBe(true);
    expect(queryFromParams(params)).toEqual(QUERY);
    expect(backLink(originFromParams(params)).href).toBe(
      `/tags?tag=${TAG_ID}&q=trip&period=year-to-date`,
    );
  });

  test('opens one cell of a query broken down by an axis', () => {
    const byCategory: ReportQuery = { ...QUERY, rows: 'category' };

    const params = paramsOf(tagDrillHref(tagsLocationOf({}), byCategory, { row: null }));

    expect(queryFromParams(params).rows).toBe('category');
    expect(cellFromParams(params).row).toBeNull();
  });
});
