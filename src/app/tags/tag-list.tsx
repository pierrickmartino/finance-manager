import Link from 'next/link';
import { INPUT_CLASS } from '@/components/named-list';
import { CARD_CLASS, GHOST_BUTTON_CLASS, LIST_ITEM_CLASS } from '@/components/surface';
import type { Tag } from '@/server/services/tags';
import { tagHref } from './view';

interface TagListProps {
  /** The Tags the filter shows. */
  tags: Tag[];
  selectedId: string | undefined;
  query: string;
}

/** The master list: a filter and the Tags A-Z with their Transaction counts. */
export function TagList({ tags, selectedId, query }: TagListProps) {
  return (
    <nav aria-label="Tags" className={`${CARD_CLASS} flex flex-col gap-3 p-3`}>
      {/* A GET form: the filter lives in the URL (?q=), like the selected Tag (?tag=). */}
      <form role="search" action="/tags" className="flex items-center gap-1">
        {selectedId && <input type="hidden" name="tag" value={selectedId} />}
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Filter Tags…"
          aria-label="Filter Tags"
          className={`${INPUT_CLASS} min-w-0 flex-1`}
        />
        {query && (
          <Link
            href={selectedId ? tagHref(selectedId, '') : '/tags'}
            className={GHOST_BUTTON_CLASS}
          >
            Clear
          </Link>
        )}
      </form>

      <ul className="flex max-h-[65vh] flex-col gap-0.5 overflow-y-auto">
        {tags.map((tag) => (
          <li key={tag.id}>
            <TagLink tag={tag} isActive={tag.id === selectedId} query={query} />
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

function TagLink({ tag, isActive, query }: { tag: Tag; isActive: boolean; query: string }) {
  return (
    <Link
      href={tagHref(tag.id, query)}
      scroll={false}
      aria-current={isActive ? 'page' : undefined}
      className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm ${
        isActive ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
      }`}
    >
      <span className="truncate">
        <span aria-hidden="true" className="text-faint">
          #{' '}
        </span>
        {tag.name}
      </span>
      <span className="text-xs text-muted tabular-nums">{tag.transactionCount}</span>
    </Link>
  );
}
