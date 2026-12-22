import { drillUrl } from '@/lib/reporting/drill-link';
import { tagsDrillOrigin } from '@/lib/reporting/drill-origin';
import type { CellRef } from '@/server/services/reporting/cell-ref';
import type { ReportQuery } from '@/server/services/reporting/query';
import type { TagsPageLocation } from '@/lib/tags/location';

/**
 * The Drill-down of a figure of a Tag's report (GLOSSARY: Drill-down), from the query it was read
 * with; its way back returns to the Tags page at `location`. A figure that is one of several (a
 * Category's, an Interval's) names its `cell` of a query with that axis.
 */
export function tagDrillHref(
  location: TagsPageLocation,
  query: ReportQuery,
  cell: CellRef = {},
): string {
  return drillUrl({ query, origin: tagsDrillOrigin(location) }, cell);
}
