import {
  DATA_DATE_CLASS,
  DATA_CELL_CLASS,
  DATA_HEAD_CLASS,
  DATA_WIDE_CLASS,
  DATA_PHONE_LINE_CLASS,
  DataTable,
} from '@/components/data-table';
import { TEXT_LINK_CLASS } from '@/components/surface';
import { ruleHref } from '@/app/rules/view';
import Link from 'next/link';
import type { Formatter } from '@/lib/format';
import type { HistoryEntry, JsonValue } from '@/server/services/history';

/** Renders a recorded value. Fields ending in "Minor" hold amounts in minor units. */
export function renderValue(field: string, value: JsonValue, fmt: Formatter): string {
  if (value === null) return '—';
  if (typeof value === 'number' && field.endsWith('Minor')) return fmt.amount(value);
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

/** Who made a change: the actor type, and its id (a Rule's links to the Rule). */
export function HistoryActor({ actorType, actorId }: Pick<HistoryEntry, 'actorType' | 'actorId'>) {
  return (
    <>
      {actorType}
      {actorId &&
        (actorType === 'rule' ? (
          <Link href={ruleHref(actorId, '')} className={`text-muted ${TEXT_LINK_CLASS}`}>
            {' '}
            {actorId}
          </Link>
        ) : (
          <span className="text-muted"> {actorId}</span>
        ))}
    </>
  );
}

/** A link to the History page with these filters. */
export function historyHref(filter: Record<string, string>): string {
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value));
  return `/history?${query.toString()}`;
}

interface HistoryTableProps {
  entries: HistoryEntry[];
  fmt: Formatter;
  /** Accessible name of the table. */
  label?: string;
  /** Readable summaries of the Batches that have one, by Batch id. */
  summaries?: Readonly<Record<string, string>>;
}

/** History entries, one row per changed field (spec 115, 116). */
export function HistoryTable({
  entries,
  fmt,
  label = 'History entries',
  summaries = {},
}: HistoryTableProps) {
  return (
    <DataTable
      label={label}
      empty="No History entries."
      head={
        <>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>When</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Actor</th>
          <th className={DATA_HEAD_CLASS}>Entity</th>
          <th className={DATA_HEAD_CLASS}>Field</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Before</th>
          <th className={DATA_HEAD_CLASS}>After</th>
          <th className={`${DATA_WIDE_CLASS} ${DATA_HEAD_CLASS}`}>Batch</th>
        </>
      }
    >
      {entries.map((entry) => (
        <HistoryRow key={entry.id} entry={entry} summary={summaries[entry.batchId]} fmt={fmt} />
      ))}
    </DataTable>
  );
}

interface HistoryRowProps {
  entry: HistoryEntry;
  /** What its Batch did, when it has a summary. */
  summary: string | undefined;
  fmt: Formatter;
}

function HistoryRow({ entry, summary, fmt }: HistoryRowProps) {
  const when = fmt.dateTime(entry.at, { hasSeconds: true });
  return (
    <tr>
      <td className={`${DATA_WIDE_CLASS} ${DATA_DATE_CLASS}`}>{when}</td>
      <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS}`}>
        <HistoryActor actorType={entry.actorType} actorId={entry.actorId} />
      </td>
      <td className={DATA_CELL_CLASS}>
        <Link
          href={historyHref({ entityType: entry.entityType, entityId: entry.entityId })}
          className={TEXT_LINK_CLASS}
        >
          {entry.entityType}
        </Link>
        <div className="font-mono text-xs break-all text-muted">{entry.entityId}</div>
        <div className={`${DATA_PHONE_LINE_CLASS} tabular-nums`}>
          {when} · {entry.actorType}
        </div>
      </td>
      <td className={DATA_CELL_CLASS}>{entry.field}</td>
      <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS} wrap-anywhere`}>
        {renderValue(entry.field, entry.before, fmt)}
      </td>
      <td className={`${DATA_CELL_CLASS} wrap-anywhere`}>
        {renderValue(entry.field, entry.after, fmt)}
        {entry.before !== null && (
          <div className={DATA_PHONE_LINE_CLASS}>
            before: {renderValue(entry.field, entry.before, fmt)}
          </div>
        )}
      </td>
      <td className={`${DATA_WIDE_CLASS} ${DATA_CELL_CLASS}`}>
        <Link
          href={historyHref({ batchId: entry.batchId })}
          className={`font-mono text-xs ${TEXT_LINK_CLASS}`}
          title={entry.batchId}
        >
          {entry.batchId.slice(0, 8)}
        </Link>
        {summary && <div className="text-xs text-muted">{summary}</div>}
      </td>
    </tr>
  );
}
