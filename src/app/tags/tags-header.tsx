import type { PeriodPreset } from '@/lib/analytics/period';
import { PeriodDates } from '@/components/period-dates';
import { PageHeader } from '@/components/page-header';
import type { ReactElement } from 'react';
import { AddButton } from '@/components/add-button';
import { tagsHref, type TagsPageLocation } from '@/lib/tags/location';
import { TagsPeriodControl } from './tags-period-control';

interface TagsHeaderProps {
  /** How many Tags there are, whatever the filter. */
  tagCount: number;
  location: TagsPageLocation;
  today: string;
  /** Each preset's dates in words. */
  dates: Record<PeriodPreset, string>;
}

/** The page's header: the Period's dates and the number of Tags, the Period control, Add Tag. */
export function TagsHeader({ tagCount, location, today, dates }: TagsHeaderProps): ReactElement {
  return (
    <PageHeader
      title="Tags"
      context={
        <>
          <PeriodDates dates={dates[location.period]} presetDates={dates} />
          <p>
            {tagCount} Tag{tagCount === 1 ? '' : 's'}
          </p>
        </>
      }
      // Keyed by location, so More shows the Period read once a pick arrives.
      period={<TagsPeriodControl key={tagsHref(location)} location={location} today={today} />}
      primary={<AddButton choices={[{ kind: 'tag', item: 'Tag' }]} />}
    />
  );
}
