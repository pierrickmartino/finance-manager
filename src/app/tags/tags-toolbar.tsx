import Link from 'next/link';
import type { ReactElement } from 'react';
import { LIST_ORDER_LABELS, ListOrderControl } from '@/components/list-order-control';
import { GHOST_BUTTON_CLASS } from '@/components/surface';
import { Input } from '@/components/ui/input';
import { tagsHref, type TagOrder, type TagsPageLocation } from '@/lib/tags/location';
import { LocationFields } from './form-location';

const TAG_ORDER_LABELS: Record<TagOrder, string> = {
  latest: 'Latest',
  spend: LIST_ORDER_LABELS.spend,
  name: LIST_ORDER_LABELS.name,
};

/** The timeline's filter and order. Each keeps the parts of the location it doesn't change. */
export function TagsToolbar({ location }: { location: TagsPageLocation }): ReactElement {
  const { query } = location;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {/* A GET form: the filter lives in the URL (?q=). It closes the open Tag, which would
          otherwise keep its lane whatever the filter. */}
      <form
        role="search"
        action="/tags"
        className="flex w-full items-center gap-1 sm:w-auto sm:min-w-64"
      >
        <LocationFields location={location} omit={['q', 'tag']} />
        <Input
          // Keyed by the filter, so Clear empties it.
          key={query}
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Filter Tags…"
          aria-label="Filter Tags"
          className="min-w-0 flex-1"
        />
        {query && (
          <Link href={tagsHref({ ...location, query: '' })} className={GHOST_BUTTON_CLASS}>
            Clear
          </Link>
        )}
      </form>
      <ListOrderControl
        label="Order Tags"
        labels={TAG_ORDER_LABELS}
        order={location.sort}
        href={(sort) => tagsHref({ ...location, sort })}
      />
    </div>
  );
}
