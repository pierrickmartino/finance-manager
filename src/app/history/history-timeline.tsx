import { TEXT_LINK_CLASS } from '@/components/surface';
import { GuardedLink } from '@/components/unsaved-changes';
import type { ReactElement } from 'react';
import type { Formatter } from '@/lib/format';
import type { HistoryEntry } from '@/server/services/history';
import type { HistoryItems } from '@/server/services/history/items';
import { groupHistoryBatches } from './history-batches';
import { HistoryActor, HistoryChange, historyHref } from './history-table';

interface HistoryTimelineProps {
  entries: readonly HistoryEntry[];
  /** Every item the entries name. */
  items: HistoryItems;
  fmt: Formatter;
  /** Accessible name of the list. */
  label: string;
}

/**
 * History as a timeline: one point per change (Batch), with when, who, and each field it
 * changed from its old value to its new one. The compact sibling of HistoryTable.
 */
export function HistoryTimeline({
  entries,
  items,
  fmt,
  label,
}: HistoryTimelineProps): ReactElement {
  return (
    <ol aria-label={label} className="flex flex-col gap-4 border-l border-rule pl-5">
      {groupHistoryBatches(entries).map((batch, index) => (
        <li key={`${batch.batchId}-${index}`} className="relative">
          <span
            aria-hidden="true"
            className="absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full bg-faint ring-4 ring-paper"
          />
          <p className="text-xs text-muted">
            <GuardedLink href={historyHref({ batchId: batch.batchId })} className={TEXT_LINK_CLASS}>
              {fmt.dateTime(batch.at)}
            </GuardedLink>{' '}
            ·{' '}
            <HistoryActor
              actorType={batch.actorType}
              actorId={batch.actorId}
              items={items}
              fmt={fmt}
            />
          </p>
          <ul className="mt-1 flex flex-col gap-0.5 text-sm">
            {batch.entries.map((entry) => (
              <li key={entry.id} className="wrap-anywhere">
                <HistoryChange entry={entry} items={items} fmt={fmt} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
