import type { ReactElement, ReactNode } from 'react';
import { AddButton } from '@/components/add-button';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';
import { tagsHref, type TagsPageLocation } from '@/lib/tags/location';
import { TagsPeriodControl } from './tags-period-control';

interface TagsHeaderProps {
  /** How many Tags there are, whatever the filter. */
  tagCount: number;
  location: TagsPageLocation;
  today: string;
  /** PROTOTYPE: in the Period control's place, keeping `?variant=`. */
  control?: ReactNode;
}

/** The page's title with its Add button, then the number of Tags and the Period control. */
export function TagsHeader({ tagCount, location, today, control }: TagsHeaderProps): ReactElement {
  return (
    <header className="flex flex-col gap-2">
      <TitleRow aside={<AddButton choices={[{ kind: 'tag', item: 'Tag' }]} />}>
        <h1 className={PAGE_TITLE_CLASS}>Tags</h1>
      </TitleRow>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-sm text-muted">
          {tagCount} Tag{tagCount === 1 ? '' : 's'}
        </p>
        {/* Keyed by location, so More shows the Period read once a pick arrives. */}
        {control ?? (
          <TagsPeriodControl key={tagsHref(location)} location={location} today={today} />
        )}
      </div>
    </header>
  );
}
