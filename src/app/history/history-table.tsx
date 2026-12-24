import { TEXT_LINK_CLASS } from '@/components/surface';
import Link from 'next/link';
import type { Formatter } from '@/lib/format';
import type { HistoryEntry, JsonValue } from '@/server/services/history';

const CELL = 'px-3 py-2 text-left align-top';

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
          <Link href={`/rules/${actorId}`} className={`text-muted ${TEXT_LINK_CLASS}`}>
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
    <div className="relative overflow-x-auto">
      <table aria-label={label} className="w-full text-sm">
        <thead className="border-b border-rule">
          <tr>
            <th className={CELL}>When</th>
            <th className={CELL}>Actor</th>
            <th className={CELL}>Entity</th>
            <th className={CELL}>Field</th>
            <th className={CELL}>Before</th>
            <th className={CELL}>After</th>
            <th className={CELL}>Batch</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule">
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td className={`${CELL} whitespace-nowrap tabular-nums`}>
                {fmt.dateTime(entry.at, { hasSeconds: true })}
              </td>
              <td className={CELL}>
                <HistoryActor actorType={entry.actorType} actorId={entry.actorId} />
              </td>
              <td className={CELL}>
                <Link
                  href={historyHref({ entityType: entry.entityType, entityId: entry.entityId })}
                  className={TEXT_LINK_CLASS}
                >
                  {entry.entityType}
                </Link>
                <div className="font-mono text-xs text-muted">{entry.entityId}</div>
              </td>
              <td className={CELL}>{entry.field}</td>
              <td className={`${CELL} break-all`}>{renderValue(entry.field, entry.before, fmt)}</td>
              <td className={`${CELL} break-all`}>{renderValue(entry.field, entry.after, fmt)}</td>
              <td className={CELL}>
                <Link
                  href={historyHref({ batchId: entry.batchId })}
                  className={`font-mono text-xs ${TEXT_LINK_CLASS}`}
                  title={entry.batchId}
                >
                  {entry.batchId.slice(0, 8)}
                </Link>
                {summaries[entry.batchId] && (
                  <div className="text-xs text-muted">{summaries[entry.batchId]}</div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
