import Link from 'next/link';
import type { ReactElement } from 'react';
import { ListOrderControl } from '@/components/list-order-control';
import { Input } from '@/components/ui/input';
import {
  CARD_CLASS,
  GHOST_BUTTON_CLASS,
  LIST_ITEM_CLASS,
  LIST_ITEM_QUIET_CLASS,
} from '@/components/surface';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { transactionCountLabel } from '@/lib/text';
import type { Tag, TagTotal } from '@/server/services/tags';
import { LocationFields } from './form-location';
import { tagsHref, type TagsPageLocation } from '@/lib/tags/location';

interface TagListProps {
  /** The Tags the filter shows, in the list's order. */
  tags: Tag[];
  /** Every Tag's total (GLOSSARY: Tag total), by Tag id. */
  totals: ReadonlyMap<string, TagTotal>;
  location: TagsPageLocation;
  fmt: Formatter;
}

/**
 * The master list: a filter, the order, and the Tags with their Tag totals over the Period. No sum
 * across them: one Transaction may carry several Tags. Every link keeps the parts of the location
 * it doesn't change.
 */
export function TagList({ tags, totals, location, fmt }: TagListProps): ReactElement {
  const { query } = location;
  return (
    <nav aria-label="Tags" className={`${CARD_CLASS} flex flex-col gap-3 p-3`}>
      {/* A GET form: the filter lives in the URL (?q=), like the selected Tag (?tag=). */}
      <form role="search" action="/tags" className="flex items-center gap-1">
        <LocationFields location={location} omit={['q']} />
        <Input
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
        order={location.sort}
        href={(sort) => tagsHref({ ...location, sort })}
      />

      <ul className="flex max-h-[65vh] flex-col gap-0.5 overflow-y-auto">
        {tags.map((tag) => (
          <li key={tag.id}>
            <TagLink tag={tag} total={totals.get(tag.id)} location={location} fmt={fmt} />
          </li>
        ))}
        {tags.length === 0 && (
          <li className="px-2 text-sm text-muted">
            {query ? `No Tag matches "${query}".` : 'No Tags yet.'}
          </li>
        )}
      </ul>
    </nav>
  );
}

interface TagLinkProps {
  tag: Tag;
  total: TagTotal | undefined;
  location: TagsPageLocation;
  fmt: Formatter;
}

/**
 * A Tag's row: its name and Tag total, the Transactions it counts in the Period said in its
 * description. A Tag with no total may be idle or have every amount left out: "Nothing counted" is
 * true of both, and the detail pane tells them apart.
 */
function TagLink({ tag, total, location, fmt }: TagLinkProps) {
  const isActive = tag.id === location.tagId;
  const totalMinor = total?.totalMinor ?? null;
  const descriptionId = `tag-count-${tag.id}`;
  return (
    <>
      <Link
        href={tagsHref({ ...location, tagId: tag.id })}
        scroll={false}
        aria-current={isActive ? 'page' : undefined}
        aria-describedby={descriptionId}
        className={`group flex items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${
          isActive ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
        }`}
      >
        <span className="truncate">
          <span aria-hidden="true" className="text-faint">
            #{' '}
          </span>
          {tag.name}
        </span>
        <span
          className={`shrink-0 text-xs tabular-nums ${
            isActive ? LIST_ITEM_QUIET_CLASS.selected : LIST_ITEM_QUIET_CLASS.idle
          }`}
        >
          {totalMinor === null
            ? 'Nothing counted'
            : fmt.amount(totalMinor, { currency: BASE_CURRENCY })}
        </span>
      </Link>
      <span id={descriptionId} hidden>
        {`${transactionCountLabel(total?.transactionCount ?? 0)} counted in the Period`}
      </span>
    </>
  );
}
