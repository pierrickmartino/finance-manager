import type { ReactElement } from 'react';
import { IntervalBarChart } from '@/components/interval-bar-chart';
import type { TagTrend as Trend } from '@/server/services/tags';
import { tagDrillHref } from './drill-links';
import type { TagsPageLocation } from '@/lib/tags/location';

interface TagTrendProps {
  tagName: string;
  trend: Trend;
  /** The page as it stands, which a bar's Drill-down returns to. */
  location: TagsPageLocation;
}

/**
 * A Tag's net by Interval, from its first counted amount in the Period to its last, each bar
 * opening its Drill-down; nothing when the Period holds nothing.
 */
export function TagTrend({ tagName, trend, location }: TagTrendProps): ReactElement | null {
  if (trend.intervals.length === 0) return null;
  return (
    <IntervalBarChart
      name={tagName}
      intervals={trend.intervals.map((interval) => ({
        ...interval,
        href: tagDrillHref(location, trend.query, { row: interval.key }),
      }))}
    />
  );
}
