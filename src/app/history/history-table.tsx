import {
  DATA_DATE_CLASS,
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_LINK_CLASS,
  DATA_WIDE_CLASS,
  DATA_PHONE_LINE_CLASS,
  DataTable,
} from '@/components/data-table';
import { ROW_LINK_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import { GuardedLink } from '@/components/unsaved-changes';
import type { ReactElement } from 'react';
import type { Formatter } from '@/lib/format';
import type { BatchDescription, HistoryEntry } from '@/server/services/history';
import type { HistoryItems } from '@/server/services/history/items';
import { describeValue, historyItemHref, itemName, itemOf } from './describe';
import { ACTOR_LABELS, ENTITY_LABELS, fieldLabel } from './labels';

interface HistoryActorProps extends Pick<HistoryEntry, 'actorType' | 'actorId'> {
  items: HistoryItems;
  fmt: Formatter;
}

/** Who made a change: by hand, the system, or the Rule or the Import that did, linked by name. */
export function HistoryActor({ actorType, actorId, items, fmt }: HistoryActorProps): ReactElement {
  const label = ACTOR_LABELS[actorType];
  if (actorId === null || (actorType !== 'rule' && actorType !== 'import')) return <>{label}</>;
  const item = itemOf(items, actorType, actorId);
  const name = itemName(item, fmt);
  const href = historyItemHref(actorType, actorId, item);
  if (!name) return <>{label}</>;
  return (
    <>
      {label}{' '}
      {href ? (
        <GuardedLink href={href} className={TEXT_LINK_CLASS}>
          {name}
        </GuardedLink>
      ) : (
        name
      )}
    </>
  );
}

/** A link to the History page with these filters. */
export function historyHref(filter: Record<string, string>): string {
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value));
  const search = query.toString();
  return search ? `/history?${search}` : '/history';
}

interface HistoryChangeProps {
  entry: HistoryEntry;
  items: HistoryItems;
  fmt: Formatter;
}

/** One change in a line: the field, then its old value to its new one. */
export function HistoryChange({ entry, items, fmt }: HistoryChangeProps): ReactElement {
  const context = { entry, items, fmt };
  return (
    <>
      <span className="text-muted">{fieldLabel(entry.field)}</span>{' '}
      {entry.before !== null && (
        <>
          <del className="text-muted">{describeValue(entry.before, context)}</del> →{' '}
        </>
      )}
      {describeValue(entry.after, context)}
    </>
  );
}

interface HistoryTableProps {
  entries: readonly HistoryEntry[];
  /** Every item the entries name. */
  items: HistoryItems;
  /** What each entry's Batch did, by Batch id. */
  batches: Readonly<Record<string, BatchDescription>>;
  fmt: Formatter;
}

/** History entries, one row per changed field (spec 115, 116). */
export function HistoryTable({ entries, items, batches, fmt }: HistoryTableProps): ReactElement {
  return (
    <DataTable
      label="History entries"
      empty="No History entries."
      head={
        <>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>When</th>
          <th className={DATA_HEAD_CLASS}>Item</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Field</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Before</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>After</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Made by</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Batch</th>
        </>
      }
    >
      {entries.map((entry) => (
        <HistoryRow
          key={entry.id}
          entry={entry}
          items={items}
          batch={batches[entry.batchId]}
          fmt={fmt}
        />
      ))}
    </DataTable>
  );
}

interface HistoryRowProps extends HistoryChangeProps {
  batch: BatchDescription | undefined;
}

const WIDE_CELL_CLASS = `${DATA_WIDE_CLASS} ${DATA_CELL_CLASS} wrap-anywhere`;

function HistoryRow({ entry, items, batch, fmt }: HistoryRowProps) {
  const context = { entry, items, fmt };
  const when = fmt.dateTime(entry.at);
  const actor = (
    <HistoryActor actorType={entry.actorType} actorId={entry.actorId} items={items} fmt={fmt} />
  );
  return (
    <tr>
      <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>{when}</td>
      <td className={`${DATA_CELL_CLASS} wrap-anywhere`}>
        <EntryItem entry={entry} items={items} fmt={fmt} />
        <div className="py-1 sm:hidden">
          <HistoryChange {...context} />
        </div>
        <div className={DATA_PHONE_LINE_CLASS}>
          <Link
            href={historyHref({ batchId: entry.batchId })}
            className={`tabular-nums ${DATA_LINK_CLASS} ${TEXT_LINK_CLASS}`}
          >
            {when}
          </Link>{' '}
          · {actor}
        </div>
      </td>
      <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS}`}>{fieldLabel(entry.field)}</td>
      <td className={`${WIDE_CELL_CLASS} text-muted`}>{describeValue(entry.before, context)}</td>
      <td className={WIDE_CELL_CLASS}>{describeValue(entry.after, context)}</td>
      <td className={WIDE_CELL_CLASS}>{actor}</td>
      <td className={WIDE_CELL_CLASS}>
        <Link
          href={historyHref({ batchId: entry.batchId })}
          className={`${DATA_LINK_CLASS} ${TEXT_LINK_CLASS}`}
        >
          {batchLabel(batch)}
        </Link>
      </td>
    </tr>
  );
}

/** What a Batch did, in its summary's words, else by how many entries it wrote. */
export function batchLabel(batch: BatchDescription | undefined): string {
  if (batch?.summary) return batch.summary;
  const count = batch?.count ?? 1;
  return count === 1 ? '1 change' : `${count} changes`;
}

/** The item an entry is about, by name, opening it; under it its kind, opening its History. */
function EntryItem({ entry, items, fmt }: HistoryChangeProps) {
  const { entityType, entityId } = entry;
  const item = itemOf(items, entityType, entityId);
  const name = itemName(item, fmt);
  const href = historyItemHref(entityType, entityId, item);
  return (
    <>
      {name && (
        <div>
          {href ? (
            <Link href={href} className={`font-medium ${DATA_LINK_CLASS} ${ROW_LINK_CLASS}`}>
              {name}
            </Link>
          ) : (
            <span className="font-medium">{name}</span>
          )}
        </div>
      )}
      <div className="text-xs text-muted">
        <Link
          href={historyHref({ entityType, entityId })}
          title={`Every change to this ${ENTITY_LABELS[entityType]}`}
          className={`${DATA_LINK_CLASS} ${TEXT_LINK_CLASS}`}
        >
          {ENTITY_LABELS[entityType]}
        </Link>
        {item?.isDeleted && ' · deleted'}
      </div>
    </>
  );
}
