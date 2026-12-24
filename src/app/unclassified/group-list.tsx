import { Icon } from '@/components/app-shell/icon';
import Link from 'next/link';
import {
  CARD_CLASS,
  KEY_HINT_CLASS,
  LIST_ITEM_CLASS,
  GHOST_BUTTON_CLASS,
} from '@/components/surface';
import type { Formatter } from '@/lib/format';
import type { UnclassifiedGroupPage } from '@/server/services/transactions/unclassified';
import { unclassifiedHref } from './view';

interface GroupListProps {
  groupPage: UnclassifiedGroupPage;
  selectedKey: string | undefined;
  fmt: Formatter;
}

/** The master list: Unclassified groups, largest first, each with a bar sized to its count. */
export function GroupList({ groupPage, selectedKey, fmt }: GroupListProps) {
  const { groups, page, pageCount } = groupPage;
  // Bars are relative to the largest group overall, which leads the first page.
  const largest = Math.max(1, ...groups.map((group) => group.count));

  return (
    <nav aria-label="Unclassified groups" className={`${CARD_CLASS} overflow-hidden`}>
      <ul className="max-h-[70vh] divide-y divide-rule overflow-y-auto">
        {groups.map((group) => {
          const isSelected = group.key === selectedKey;
          return (
            <li key={group.key}>
              <Link
                href={unclassifiedHref({ page, group: group.key })}
                aria-current={isSelected ? 'true' : undefined}
                className={`flex flex-col gap-1 px-4 py-2.5 ${
                  isSelected ? LIST_ITEM_CLASS.selected : LIST_ITEM_CLASS.idle
                }`}
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm font-medium">
                    {group.description || '(no description)'}
                  </span>
                  <span className="text-sm tabular-nums">{group.count}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span aria-hidden className="h-1 flex-1 rounded-full bg-sunken">
                    <span
                      className="block h-1 rounded-full bg-faint"
                      style={{ width: `${(group.count / largest) * 100}%` }}
                    />
                  </span>
                  <span className="text-xs text-muted tabular-nums">
                    {fmt.date(group.latestBookingDate)}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {pageCount > 1 && (
        <div
          role="navigation"
          aria-label="Pages"
          className="flex items-center justify-between border-t border-rule px-4 py-2 text-xs"
        >
          {page > 1 ? (
            <Link href={unclassifiedHref({ page: page - 1 })} className={GHOST_BUTTON_CLASS}>
              <Icon name="collapse" />
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span>
            Page {page} of {pageCount}
          </span>
          {page < pageCount ? (
            <Link href={unclassifiedHref({ page: page + 1 })} className={GHOST_BUTTON_CLASS}>
              Next
              <Icon name="expand" />
            </Link>
          ) : (
            <span />
          )}
        </div>
      )}
      <KeyLegend />
    </nav>
  );
}

/**
 * The page's keys, at the list's foot: the groups have no step controls to carry `j` and `k`.
 * Hidden below `md`, where there is rarely a keyboard; the controls name their keys themselves.
 */
function KeyLegend() {
  const keys: { caps: string[]; label: string }[] = [
    { caps: ['k', 'j'], label: 'previous / next group' },
    { caps: ['c'], label: 'Category' },
  ];
  return (
    <p className="hidden flex-wrap items-center gap-x-3 gap-y-1 border-t border-rule px-4 py-2 text-xs text-muted md:flex">
      {keys.map(({ caps, label }) => (
        <span key={label} className="inline-flex items-center gap-1">
          {caps.map((cap) => (
            <kbd key={cap} className={KEY_HINT_CLASS}>
              {cap}
            </kbd>
          ))}
          {label}
        </span>
      ))}
    </p>
  );
}
