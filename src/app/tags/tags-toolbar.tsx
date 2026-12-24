'use client';

import type { ReactElement } from 'react';
import { LIST_ORDER_LABELS, ListOrderControl } from '@/components/list-order-control';
import { Toolbar } from '@/components/toolbar';
import { FilterBox } from '@/components/filter-box';
import { useTypedFilter } from '@/components/use-typed-filter';
import { tagsHref, type TagOrder, type TagsPageLocation } from '@/lib/tags/location';
import { LocationFields } from './form-location';

const TAG_ORDER_LABELS: Record<TagOrder, string> = {
  latest: 'Latest',
  spend: LIST_ORDER_LABELS.spend,
  name: LIST_ORDER_LABELS.name,
};

/** The timeline's filter and order. Each keeps the parts of the location it doesn't change. */
export function TagsToolbar({ location }: { location: TagsPageLocation }): ReactElement {
  // It closes the open Tag, which would otherwise keep its lane whatever the filter.
  const filter = useTypedFilter(location.query, (query) =>
    tagsHref({ ...location, query, tagId: undefined }),
  );
  return (
    <Toolbar
      end={
        <ListOrderControl
          label="Order Tags"
          labels={TAG_ORDER_LABELS}
          order={location.sort}
          href={(sort) => tagsHref({ ...location, query: filter.query, sort })}
        />
      }
    >
      <FilterBox label="Filter Tags" action="/tags" filter={filter}>
        <LocationFields location={location} omit={['q', 'tag']} />
      </FilterBox>
    </Toolbar>
  );
}
